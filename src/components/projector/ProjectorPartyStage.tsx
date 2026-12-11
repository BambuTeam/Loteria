"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Clock,
  Gift,
  Hand,
  HelpCircle,
  Music,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatedSongSticker } from "@/components/AnimatedSongSticker";
import { useSynchronizedSongPlayer } from "@/hooks/useSynchronizedSongPlayer";
import { fireWinnerConfetti } from "@/lib/confetti";
import {
  RAFFLE_GIFT_NUMBERS,
  TEAM_NUMBERS,
  TEAM_THEMES,
  clampRaffleGiftNumber,
  formatRaffleGiftLabel,
} from "@/lib/partyDefaults";
import {
  playBuzzerChime,
  playRouletteTick,
  playWinnerFanfare,
} from "@/lib/sound";
import {
  compareTriviaScores,
  formatTriviaTimeSec,
} from "@/lib/triviaQuestions";
import { cn } from "@/lib/utils";
import type {
  ActiveModule,
  BrandAssets,
  PartyModulesState,
  PlayerItem,
  TeamNumber,
} from "@/types/game";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;
const OPTION_BADGE_COLORS = [
  "bg-[#022C70] text-white",
  "bg-[#1D4ED8] text-white",
  "bg-[#C8102E] text-white",
  "bg-amber-600 text-white",
] as const;

interface ProjectorPartyStageProps {
  activeModule: Exclude<ActiveModule, "LOTERIA">;
  modules: PartyModulesState;
  players: PlayerItem[];
  brand: BrandAssets;
  soundEnabled: boolean;
  isExpanded?: boolean;
}

export function ProjectorPartyStage({
  activeModule,
  modules,
  players,
  brand,
  soundEnabled,
  isExpanded = true,
}: ProjectorPartyStageProps) {
  if (activeModule === "TRIVIA") {
    return (
      <TriviaProjectorView
        modules={modules}
        playersCount={players.length}
        soundEnabled={soundEnabled}
        isExpanded={isExpanded}
      />
    );
  }
  if (activeModule === "GUESS_SONG") {
    return (
      <GuessSongProjectorView
        modules={modules}
        players={players}
        soundEnabled={soundEnabled}
        isExpanded={isExpanded}
      />
    );
  }
  return (
    <RaffleProjectorView
      modules={modules}
      players={players}
      brand={brand}
      soundEnabled={soundEnabled}
      isExpanded={isExpanded}
    />
  );
}

// ============================================================================
// 1. TRIVIA PROJECTOR
// ============================================================================

function TriviaProjectorView({
  modules,
  playersCount,
  soundEnabled,
  isExpanded,
}: {
  modules: PartyModulesState;
  playersCount: number;
  soundEnabled: boolean;
  isExpanded: boolean;
}) {
  const { trivia } = modules;
  const question = trivia.questions[trivia.currentQuestionIndex] ?? null;
  const [remainingMs, setRemainingMs] = useState(trivia.durationSec * 1000);
  const celebratedTriviaPodiumRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      trivia.triviaPodiumRevealed &&
      trivia.triviaPodiumRevealedAtMs &&
      celebratedTriviaPodiumRef.current !== trivia.triviaPodiumRevealedAtMs
    ) {
      celebratedTriviaPodiumRef.current = trivia.triviaPodiumRevealedAtMs;
      fireWinnerConfetti("projector");
      if (soundEnabled) playWinnerFanfare(true);
    }
  }, [
    trivia.triviaPodiumRevealed,
    trivia.triviaPodiumRevealedAtMs,
    soundEnabled,
  ]);

  useEffect(() => {
    if (trivia.status !== "QUESTION" || !trivia.questionStartedAt) {
      setRemainingMs(trivia.durationSec * 1000);
      return;
    }
    const durationMs = Math.max(5000, trivia.durationSec * 1000);
    const tick = () => {
      const elapsed = Date.now() - (trivia.questionStartedAt ?? Date.now());
      setRemainingMs(Math.max(0, durationMs - elapsed));
    };
    tick();
    const id = window.setInterval(tick, 60);
    return () => window.clearInterval(id);
  }, [trivia.status, trivia.questionStartedAt, trivia.durationSec]);

  const answers = useMemo(
    () => (question ? Object.values(trivia.answersByQuestion[question.id] ?? {}) : []),
    [question, trivia.answersByQuestion]
  );

  const top5 = useMemo(() => {
    const source =
      trivia.officialLeaderboard ?? Object.values(trivia.scores);
    return [...source].sort(compareTriviaScores).slice(0, 5);
  }, [trivia.officialLeaderboard, trivia.scores]);

  const maxPoints = top5[0]?.points || 1;
  const durationMs = Math.max(5000, trivia.durationSec * 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / durationMs) * 100));
  const secondsLeft = Math.ceil(remainingMs / 1000);

  if (trivia.triviaPodiumRevealed) {
    const first = top5[0] ?? null;
    const second = top5[1] ?? null;
    const third = top5[2] ?? null;
    const honorable = top5.slice(3, 5);
    const olympicCols = [
      { entry: second, place: 2 as const },
      { entry: first, place: 1 as const },
      { entry: third, place: 3 as const },
    ];
    const totalQ = trivia.questions.length;

    return (
      <motion.div
        key={`trivia-podium-${trivia.triviaPodiumRevealedAtMs ?? "live"}`}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "relative z-10 mx-auto flex h-full w-full flex-col items-center justify-between gap-3 py-1",
          isExpanded ? "max-w-[1720px]" : "max-w-5xl"
        )}
      >
        <div className="shrink-0 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/70 bg-amber-50/90 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.16em] text-[#022C70]">
            <Trophy className="h-4 w-4 text-[#D4AF37]" />
            Trivia Corporativa · Ganadores Oficiales
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-black tracking-[-0.03em] text-slate-900 sm:text-4xl xl:text-5xl">
            🏆 Podio Final · Top 3
          </h1>
        </div>

        {top5.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-lg font-medium text-slate-400">
              Aún no hay puntajes registrados para el podio.
            </p>
          </div>
        ) : (
          <>
            {/* Olympic Top 3 Columns: 2nd Left, 1st Elevated Center, 3rd Right */}
            <div className="grid min-h-0 w-full flex-1 grid-cols-3 items-end gap-3 sm:gap-5 xl:gap-6">
              {olympicCols.map(({ entry, place }) => {
                if (!entry) return <div key={place} />;
                const isFirst = place === 1;
                const isSecond = place === 2;
                const medalLabel = isFirst
                  ? "🥇 1ER LUGAR"
                  : isSecond
                    ? "🥈 2DO LUGAR"
                    : "🥉 3ER LUGAR";

                return (
                  <motion.div
                    key={`trv-pod-${place}-${entry.playerId}`}
                    initial={{ opacity: 0, y: 36, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      delay: isFirst ? 0.2 : isSecond ? 0.08 : 0.32,
                      type: "spring",
                      stiffness: 240,
                      damping: 22,
                    }}
                    className={cn(
                      "flex flex-col justify-between overflow-hidden rounded-3xl border-2 bg-white shadow-card",
                      isFirst
                        ? "h-full max-h-[96%] border-[#D4AF37] bg-gradient-to-b from-amber-50/80 via-white to-white ring-4 ring-[#D4AF37]/20"
                        : isSecond
                          ? "h-[86%] border-slate-300 bg-gradient-to-b from-slate-50/90 via-white to-white"
                          : "h-[78%] border-amber-200/80 bg-gradient-to-b from-orange-50/50 via-white to-white"
                    )}
                  >
                    <div
                      className={cn(
                        "w-full shrink-0",
                        isFirst
                          ? "h-3 bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]"
                          : isSecond
                            ? "h-2 bg-[#1D4ED8]"
                            : "h-2 bg-amber-500"
                      )}
                    />

                    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 px-4 py-4 text-center sm:px-6">
                      {isFirst && (
                        <motion.span
                          animate={{ y: [0, -5, 0], rotate: [-4, 4, -4] }}
                          transition={{
                            duration: 2.3,
                            repeat: Infinity,
                            ease: "easeInOut",
                          }}
                          className="text-4xl leading-none xl:text-5xl"
                          aria-hidden="true"
                        >
                          👑
                        </motion.span>
                      )}

                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-3.5 py-1 font-display text-xs font-black uppercase tracking-[0.12em] xl:text-sm",
                          isFirst
                            ? "bg-[#D4AF37]/25 text-[#92400E]"
                            : isSecond
                              ? "bg-slate-200/80 text-slate-700"
                              : "bg-amber-100/80 text-amber-900"
                        )}
                      >
                        {medalLabel}
                      </span>

                      <div className="w-full">
                        <h2
                          className={cn(
                            "break-words font-display font-black leading-tight tracking-[-0.02em] text-slate-900",
                            isFirst
                              ? "text-2xl sm:text-3xl xl:text-4xl"
                              : "text-xl sm:text-2xl xl:text-3xl"
                          )}
                        >
                          {entry.playerName}
                        </h2>
                        {entry.department && entry.department !== "General" && (
                          <p className="mt-1 text-xs font-semibold text-slate-500 sm:text-sm">
                            {entry.department}
                          </p>
                        )}
                      </div>

                      <p
                        className={cn(
                          "font-display font-black tabular-nums tracking-[-0.03em] text-[#022C70]",
                          isFirst
                            ? "text-4xl sm:text-5xl xl:text-6xl"
                            : "text-3xl sm:text-4xl xl:text-5xl"
                        )}
                      >
                        {entry.points.toLocaleString("es-GT")}{" "}
                        <span className="text-base font-bold text-slate-400 xl:text-lg">
                          pts
                        </span>
                      </p>

                      {/* Precision & Speed Transparency Badge */}
                      <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-1.5 font-mono text-xs font-extrabold tabular-nums text-emerald-900 sm:text-sm">
                        <span>
                          ✅ {entry.correctCount}/{totalQ}
                        </span>
                        <span className="text-emerald-300">·</span>
                        <span>
                          ⚡ {formatTriviaTimeSec(entry.totalCorrectTimeMs)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* 4th & 5th Place Honorable Mention Strip */}
            {honorable.length > 0 && (
              <div className="grid w-full shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
                {honorable.map((entry, idx) => {
                  const placeNum = idx + 4;
                  return (
                    <div
                      key={entry.playerId}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-[#F8FAFC] px-4 py-2.5 shadow-2xs"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200/90 font-display text-xs font-extrabold text-slate-700">
                          {placeNum}°
                        </span>
                        <div className="min-w-0 text-left">
                          <p className="truncate font-display text-base font-bold text-slate-900">
                            {entry.playerName}
                          </p>
                          <p className="text-xs font-medium text-slate-500">
                            {entry.department && entry.department !== "General"
                              ? `${entry.department} · `
                              : ""}
                            ✅ {entry.correctCount}/{totalQ} · ⚡{" "}
                            <span className="font-mono font-bold text-emerald-700 tabular-nums">
                              {formatTriviaTimeSec(entry.totalCorrectTimeMs)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-display text-xl font-extrabold tabular-nums text-[#022C70]">
                        {entry.points.toLocaleString("es-GT")}{" "}
                        <span className="text-xs font-semibold text-slate-400">
                          pts
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </motion.div>
    );
  }

  if (trivia.status === "LEADERBOARD") {
    return (
      <motion.div
        key="trivia-leaderboard"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          "relative z-10 mx-auto flex h-full w-full flex-col items-center justify-center",
          isExpanded ? "max-w-[1440px]" : "max-w-4xl"
        )}
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-amber-50/70 px-4 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#022C70]">
          <Trophy className="h-4 w-4 text-[#D4AF37]" />
          Podio Top 5 · Trivia en Vivo
        </div>

        <h1 className="mt-2.5 font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900 xl:text-5xl">
          Tabla de Posiciones
        </h1>

        {top5.length === 0 ? (
          <p className="mt-6 text-lg text-slate-400">
            Aún no hay puntajes registrados.
          </p>
        ) : (
          <div className="mt-5 w-full space-y-2.5 xl:mt-7 xl:space-y-3">
            {top5.map((entry, idx) => {
              const barPct = Math.max(18, Math.round((entry.points / maxPoints) * 100));
              return (
                <motion.div
                  key={entry.playerId}
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.08 }}
                  className={cn(
                    "relative overflow-hidden rounded-2xl border px-4 py-3 shadow-soft xl:p-4",
                    idx === 0
                      ? "border-[#D4AF37] bg-amber-50/40"
                      : "border-slate-200 bg-[#F8FAFC]"
                  )}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${barPct}%` }}
                    transition={{ duration: 0.65, ease: "easeOut" }}
                    className={cn(
                      "absolute inset-y-0 left-0 opacity-15",
                      idx === 0 ? "bg-[#D4AF37]" : "bg-[#1D4ED8]"
                    )}
                  />
                  <div className="relative flex items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-base font-extrabold tabular-nums xl:h-11 xl:w-11 xl:text-lg",
                          idx === 0
                            ? "bg-[#022C70] text-[#F3D57C]"
                            : "border border-slate-200 bg-white text-slate-700"
                        )}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0 text-left">
                        <p className="truncate font-display text-lg font-bold tracking-[-0.02em] text-slate-900 xl:text-2xl">
                          {entry.playerName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                          <span>{entry.department}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-700 tabular-nums">
                            {entry.correctCount}/{trivia.questions.length}{" "}
                            {entry.correctCount === 1 ? "acierto" : "aciertos"}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-emerald-700 ring-1 ring-emerald-200/80">
                            <Clock className="h-3 w-3" />
                            {formatTriviaTimeSec(entry.totalCorrectTimeMs)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="shrink-0 font-display text-xl font-extrabold tabular-nums text-[#022C70] xl:text-3xl">
                      {entry.points.toLocaleString("es-GT")}{" "}
                      <span className="text-sm font-semibold text-slate-400">
                        pts
                      </span>
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>
    );
  }

  if (trivia.status === "IDLE" || !question) {
    return (
      <motion.div
        key="trivia-idle"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative z-10 mx-auto flex h-full w-full max-w-[1600px] flex-col items-center justify-center text-center"
      >
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-blue-200 bg-blue-50 text-[#1D4ED8]">
          <HelpCircle className="h-10 w-10" />
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {question?.isBonus && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37] bg-amber-50 px-4 py-1 text-sm font-extrabold uppercase tracking-[0.14em] text-amber-800">
              ★ PREGUNTA BONUS
            </span>
          )}
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#1D4ED8] xl:text-base">
            Pregunta {trivia.currentQuestionIndex + 1} de {trivia.questions.length}
            {question?.category ? ` · ${question.category}` : ""}
          </p>
        </div>
        <h1
          className={cn(
            "mt-3 font-display font-extrabold tracking-[-0.03em] text-slate-900",
            isExpanded ? "text-5xl xl:text-6xl 2xl:text-7xl" : "text-4xl xl:text-5xl"
          )}
        >
          Trivia Corporativa Lista
        </h1>
        <p className="mt-4 max-w-4xl text-xl text-slate-500 xl:text-2xl">
          Prepara tu celular. Responde rápido para ganar hasta 2,000 pts por pregunta (¡4,000 pts en Bonus!).
        </p>
      </motion.div>
    );
  }

  const isReveal = trivia.status === "REVEAL";
  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressPct / 100);

  return (
    <motion.div
      key={`trivia-q-${question.id}-${trivia.status}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "relative z-10 mx-auto flex h-full w-full flex-col justify-between gap-4 py-1",
        isExpanded ? "max-w-[1720px]" : "max-w-5xl"
      )}
    >
      {/* Top Meta Row + Giant Circular Countdown Timer (77" TV) */}
      <div className="shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {question.isBonus && (
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#D4AF37] bg-amber-50 px-4 py-1.5 text-sm font-extrabold uppercase tracking-[0.14em] text-amber-800 shadow-sm">
                ★ PREGUNTA BONUS · 2× PUNTOS
              </span>
            )}
            <span className="rounded-full border border-slate-200 bg-[#F8FAFC] px-4 py-1.5 text-sm font-bold uppercase tracking-[0.14em] text-slate-700">
              Pregunta {trivia.currentQuestionIndex + 1}/{trivia.questions.length} ·{" "}
              {question.category || "Cultura Tritech"}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 font-display text-sm font-bold tabular-nums text-[#1D4ED8] xl:text-base">
              <Users className="h-4 w-4" />
              {answers.length} / {playersCount} respuestas
            </span>

            {!isReveal && (
              <div
                aria-label={`Tiempo restante: ${secondsLeft} segundos`}
                className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-white shadow-card ring-1 ring-slate-200"
              >
                <svg
                  className="-rotate-90 h-24 w-24"
                  viewBox="0 0 96 96"
                  aria-hidden="true"
                >
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="8"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke={secondsLeft <= 5 ? "#C8102E" : "#1D4ED8"}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                    className="transition-[stroke-dashoffset] duration-75"
                  />
                </svg>
                <span
                  className={cn(
                    "absolute font-display text-4xl font-black tabular-nums tracking-[-0.03em]",
                    secondsLeft <= 5 ? "text-[#C8102E]" : "text-[#022C70]"
                  )}
                >
                  {secondsLeft}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Fluid Countdown Progress Bar */}
        {!isReveal && (
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-75",
                secondsLeft <= 5 ? "bg-[#C8102E]" : "bg-[#1D4ED8]"
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Giant Editorial Question (77" TV) */}
      <div className="flex flex-1 items-center justify-center px-2">
        <h1
          className={cn(
            "text-center font-display font-extrabold leading-tight tracking-[-0.03em] text-slate-900",
            isExpanded
              ? "text-3xl md:text-5xl xl:text-6xl"
              : "text-3xl md:text-4xl xl:text-5xl"
          )}
        >
          {question.question}
        </h1>
      </div>

      {/* 4 Tall High-Contrast Option Cards (A, B, C, D) */}
      <div className="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6">
        {question.options.map((opt, idx) => {
          const isCorrect = idx === question.correctIndex;
          const voteCount = answers.filter((a) => a.optionIndex === idx).length;
          const votePct =
            answers.length > 0
              ? Math.round((voteCount / answers.length) * 100)
              : 0;

          return (
            <motion.div
              key={idx}
              animate={
                isReveal && isCorrect
                  ? { scale: [1, 1.025, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.45 }}
              className={cn(
                "relative flex min-h-[110px] items-center justify-between gap-4 overflow-hidden rounded-3xl border-2 p-5 transition-all md:p-6",
                isReveal
                  ? isCorrect
                    ? "border-emerald-500 bg-emerald-50/75 shadow-card"
                    : "border-slate-200 bg-slate-50/60 opacity-50"
                  : "border-slate-200 bg-[#F8FAFC]"
              )}
            >
              <div className="flex min-w-0 items-center gap-4 md:gap-5">
                <span
                  className={cn(
                    "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-2xl font-extrabold shadow-sm md:h-14 md:w-14",
                    isReveal && isCorrect
                      ? "bg-emerald-600 text-white"
                      : OPTION_BADGE_COLORS[idx]
                  )}
                >
                  {isReveal && isCorrect ? (
                    <Check className="h-7 w-7 stroke-[3]" />
                  ) : (
                    OPTION_LETTERS[idx]
                  )}
                </span>
                <span
                  className={cn(
                    "font-display font-bold leading-snug tracking-[-0.01em] text-slate-900",
                    isExpanded
                      ? "text-2xl md:text-3xl"
                      : "text-xl md:text-2xl"
                  )}
                >
                  {opt}
                </span>
              </div>

              {isReveal && (
                <div className="shrink-0 text-right">
                  <p className="font-display text-2xl font-extrabold tabular-nums text-slate-900 md:text-3xl">
                    {votePct}%
                  </p>
                  <p className="text-xs font-semibold tabular-nums text-slate-500">
                    {voteCount} {voteCount === 1 ? "voto" : "votos"}
                  </p>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

function AnimatedEqualizer({
  active,
  barClassName = "bg-[#1D4ED8]",
}: {
  active: boolean;
  barClassName?: string;
}) {
  const heights = [
    ["30%", "95%", "45%", "80%", "30%"],
    ["65%", "25%", "100%", "40%", "65%"],
    ["40%", "85%", "30%", "100%", "40%"],
    ["80%", "35%", "75%", "25%", "80%"],
  ];

  return (
    <span
      className="inline-flex h-4 items-end gap-[2.5px]"
      aria-hidden="true"
    >
      {heights.map((seq, idx) => (
        <motion.span
          key={idx}
          animate={active ? { height: seq } : { height: "25%" }}
          transition={
            active
              ? {
                  duration: 0.72 + idx * 0.1,
                  repeat: Infinity,
                  ease: "easeInOut",
                }
              : { duration: 0.2 }
          }
          className={cn("w-[3px] rounded-full", barClassName)}
        />
      ))}
    </span>
  );
}

// ============================================================================
// 2. ADIVINA LA CANCIÓN PROJECTOR (Emojis Gigantes + Marcador 5 Equipos + Turno)
// ============================================================================

function GuessSongProjectorView({
  modules,
  players,
  soundEnabled,
  isExpanded,
}: {
  modules: PartyModulesState;
  players: PlayerItem[];
  soundEnabled: boolean;
  isExpanded: boolean;
}) {
  const { guessSong } = modules;
  const currentSong = guessSong.songs[guessSong.currentSongIndex] ?? null;
  const activeSpeaker = guessSong.buzzedBy ?? guessSong.buzzQueue[0] ?? null;
  const celebratedSongRef = useRef<string | null>(null);
  const celebratedPodiumRef = useRef<number | null>(null);
  const lastBuzzedChimeRef = useRef<string | null>(null);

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
    externalMuted: !soundEnabled,
  });

  // Play crisp buzzer bell chime whenever a fresh player wins the floor
  useEffect(() => {
    if (
      (guessSong.status === "BUZZED" || guessSong.status === "OPEN") &&
      activeSpeaker
    ) {
      const buzzKey = `${activeSpeaker.playerId}-${activeSpeaker.timestampMs}`;
      if (lastBuzzedChimeRef.current !== buzzKey) {
        lastBuzzedChimeRef.current = buzzKey;
        if (soundEnabled) playBuzzerChime(true);
      }
    }
  }, [guessSong.status, activeSpeaker, soundEnabled]);

  const memberCounts = useMemo(() => {
    const map: Record<TeamNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const p of players) {
      if (p.teamNumber && p.teamNumber >= 1 && p.teamNumber <= 5) {
        map[p.teamNumber] += 1;
      }
    }
    return map;
  }, [players]);

  // Trigger subtle celebration when a team wins +100 pts and song is revealed
  useEffect(() => {
    const key = `${currentSong?.id ?? ""}-${guessSong.winnerTeam ?? ""}-${guessSong.revealedAtMs ?? ""}`;
    if (
      guessSong.status === "REVEALED" &&
      guessSong.winnerTeam &&
      celebratedSongRef.current !== key
    ) {
      celebratedSongRef.current = key;
      fireWinnerConfetti("projector");
      if (soundEnabled) playWinnerFanfare(true);
    }
  }, [
    guessSong.status,
    guessSong.winnerTeam,
    guessSong.revealedAtMs,
    currentSong?.id,
    soundEnabled,
  ]);

  // Trigger confetti + fanfare when the Final Team Podium is revealed
  useEffect(() => {
    if (
      guessSong.songPodiumRevealed &&
      guessSong.songPodiumRevealedAtMs &&
      celebratedPodiumRef.current !== guessSong.songPodiumRevealedAtMs
    ) {
      celebratedPodiumRef.current = guessSong.songPodiumRevealedAtMs;
      fireWinnerConfetti("projector");
      if (soundEnabled) playWinnerFanfare(true);
    }
  }, [
    guessSong.songPodiumRevealed,
    guessSong.songPodiumRevealedAtMs,
    soundEnabled,
  ]);

  const podiumAll5 = useMemo(() => {
    const liveMembersByTeam = (teamNum: TeamNumber) =>
      players
        .filter((p) => p.teamNumber === teamNum)
        .map((p) => ({
          playerId: p.playerId,
          name: p.playerName,
          playerName: p.playerName,
          department: p.department || "",
        }))
        .sort((a, b) =>
          a.playerName.localeCompare(b.playerName, "es", {
            sensitivity: "base",
          })
        );

    const mergeMembers = (
      teamNum: TeamNumber,
      stored?: Array<{
        playerId: string;
        name?: string;
        playerName: string;
        department: string;
      }>
    ) => {
      const byId = new Map<
        string,
        { playerId: string; playerName: string; department: string }
      >();
      for (const m of stored ?? []) {
        byId.set(m.playerId, {
          playerId: m.playerId,
          playerName: m.playerName || m.name || "",
          department: m.department || "",
        });
      }
      for (const m of liveMembersByTeam(teamNum)) {
        byId.set(m.playerId, {
          playerId: m.playerId,
          playerName: m.playerName,
          department: m.department,
        });
      }
      return Array.from(byId.values()).sort((a, b) =>
        a.playerName.localeCompare(b.playerName, "es", { sensitivity: "base" })
      );
    };

    if (guessSong.songPodium && guessSong.songPodium.length > 0) {
      return guessSong.songPodium.map((entry, idx) => ({
        ...entry,
        place: (idx + 1) as 1 | 2 | 3 | 4 | 5,
        members: mergeMembers(entry.teamNumber, entry.members),
      }));
    }

    return TEAM_NUMBERS.map((num) => ({
      place: 1 as 1 | 2 | 3 | 4 | 5,
      teamNumber: num,
      score:
        guessSong.teamScores[String(num) as "1" | "2" | "3" | "4" | "5"] ?? 0,
      roundsWon: 0,
      members: liveMembersByTeam(num),
    }))
      .sort((a, b) => b.score - a.score || a.teamNumber - b.teamNumber)
      .map((entry, idx) => ({
        ...entry,
        place: (idx + 1) as 1 | 2 | 3 | 4 | 5,
      }));
  }, [guessSong.songPodium, guessSong.teamScores, players]);

  if (guessSong.songPodiumRevealed) {
    // Olympic ordering: 2nd (Left), 1st (Center, highlighted with crown), 3rd (Right)
    const first = podiumAll5[0] ?? null;
    const second = podiumAll5[1] ?? null;
    const third = podiumAll5[2] ?? null;
    const honorableMentions = podiumAll5.slice(3, 5);
    const olympicColumns = [
      { entry: second, place: 2 as const },
      { entry: first, place: 1 as const },
      { entry: third, place: 3 as const },
    ];

    return (
      <motion.div
        key={`song-podium-${guessSong.songPodiumRevealedAtMs ?? "live"}`}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "relative z-10 mx-auto flex h-full w-full flex-col items-center justify-between gap-2.5 xl:gap-3.5",
          isExpanded ? "max-w-[1720px]" : "max-w-5xl"
        )}
      >
        {/* Podium Hero Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/70 bg-amber-50/90 px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#022C70]">
            <Trophy className="h-3.5 w-3.5 text-[#D4AF37]" />
            Adivina la Canción · Resultados Oficiales
          </span>
          <h1 className="font-display text-2xl font-black tracking-[-0.03em] text-slate-900 sm:text-3xl xl:text-4xl">
            🏆 Podio Final por Equipos
          </h1>
        </div>

        {/* Olympic Podium Columns (2nd Left, 1st Giant Center, 3rd Right) — Full Unclipped Rosters */}
        <div className="grid min-h-0 w-full flex-1 grid-cols-3 items-stretch gap-3 sm:gap-4 xl:gap-5">
          {olympicColumns.map(({ entry, place }) => {
            if (!entry) return <div key={place} />;
            const theme = TEAM_THEMES[entry.teamNumber];
            const isFirst = place === 1;
            const isSecond = place === 2;
            const medalLabel = isFirst
              ? "🥇 1ER LUGAR"
              : isSecond
                ? "🥈 2DO LUGAR"
                : "🥉 3ER LUGAR";

            const count = entry.members.length;
            const showDept = count <= 8;
            const gridLayoutClass =
              count <= 4
                ? "grid-cols-1 gap-1.5"
                : count <= 10
                  ? "grid-cols-2 gap-1.5"
                  : count <= 16
                    ? "grid-cols-2 xl:grid-cols-3 gap-1"
                    : "flex flex-wrap justify-center gap-1";
            const badgeTextClass =
              count <= 4
                ? "px-3 py-1.5 text-sm xl:text-base"
                : count <= 10
                  ? "px-2.5 py-1 text-xs xl:text-sm"
                  : count <= 16
                    ? "px-2 py-0.5 text-[11px] xl:text-xs"
                    : "px-2 py-0.5 text-[10px] xl:text-[11px]";

            return (
              <motion.div
                key={`podium-col-${place}-${entry.teamNumber}`}
                initial={{ opacity: 0, y: 32, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  delay: isFirst ? 0.2 : isSecond ? 0.08 : 0.3,
                  type: "spring",
                  stiffness: 240,
                  damping: 22,
                }}
                className={cn(
                  "flex min-h-0 flex-col overflow-hidden rounded-3xl border-2 bg-white shadow-card",
                  isFirst
                    ? "border-[#D4AF37] bg-gradient-to-b from-amber-50/75 via-white to-white ring-4 ring-[#D4AF37]/20"
                    : isSecond
                      ? "mt-2 border-slate-300 bg-gradient-to-b from-slate-50/90 via-white to-white xl:mt-3"
                      : "mt-4 border-amber-200/80 bg-gradient-to-b from-orange-50/50 via-white to-white xl:mt-5"
                )}
              >
                {/* Top Accent Strip in Official Team Color */}
                <div
                  className={cn(
                    "w-full shrink-0",
                    isFirst ? "h-3" : "h-2",
                    theme.solidBg
                  )}
                />

                <div className="flex min-h-0 flex-1 flex-col items-center px-3 py-2.5 text-center sm:px-4 sm:py-3">
                  {/* Compact Score & Medal Header */}
                  <div className="flex shrink-0 flex-col items-center">
                    <div className="flex items-center gap-2">
                      {isFirst && (
                        <motion.span
                          animate={{ y: [0, -4, 0], rotate: [-4, 4, -4] }}
                          transition={{
                            duration: 2.4,
                            repeat: Infinity,
                            ease: "easeInOut",
                          }}
                          className="text-2xl leading-none xl:text-3xl"
                          aria-hidden="true"
                        >
                          👑
                        </motion.span>
                      )}
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-3 py-0.5 font-display text-xs font-black uppercase tracking-[0.1em] xl:text-sm",
                          isFirst
                            ? "bg-[#D4AF37]/25 text-[#92400E]"
                            : isSecond
                              ? "bg-slate-200/80 text-slate-700"
                              : "bg-amber-100/80 text-amber-900"
                        )}
                      >
                        {medalLabel}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
                      <span
                        className={cn(
                          "inline-flex items-center justify-center rounded-xl px-3.5 py-1 font-display font-extrabold text-white shadow-soft",
                          theme.solidBg,
                          isFirst
                            ? "text-lg sm:text-xl xl:text-2xl"
                            : "text-base sm:text-lg xl:text-xl"
                        )}
                      >
                        Equipo #{entry.teamNumber}
                      </span>
                      <span
                        className={cn(
                          "font-display font-black tabular-nums tracking-[-0.03em] text-slate-900",
                          isFirst
                            ? "text-3xl sm:text-4xl xl:text-5xl"
                            : "text-2xl sm:text-3xl xl:text-4xl"
                        )}
                      >
                        {entry.score}
                        <span className="ml-1 text-sm font-bold text-slate-400">
                          pts
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Full Unclipped Roster of EVERY Teammate */}
                  <div className="mt-2.5 flex min-h-0 w-full flex-1 flex-col justify-center rounded-2xl border border-slate-200/80 bg-[#F8FAFC]/95 p-2.5">
                    <p className="mb-1.5 shrink-0 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                      Integrantes ({count})
                    </p>
                    {count === 0 ? (
                      <p className="text-xs text-slate-400">
                        Sin integrantes asignados
                      </p>
                    ) : (
                      <div
                        className={cn(
                          "w-full",
                          count <= 16 ? "grid" : "",
                          gridLayoutClass
                        )}
                      >
                        {entry.members.map((m) => (
                          <div
                            key={m.playerId}
                            className={cn(
                              "flex flex-col items-center justify-center rounded-xl border border-slate-200/90 bg-white text-center shadow-2xs",
                              badgeTextClass
                            )}
                          >
                            <span className="break-words font-sans font-bold leading-tight text-slate-900">
                              {m.playerName}
                            </span>
                            {showDept &&
                              m.department &&
                              m.department !== "General" && (
                                <span className="mt-0.5 text-[10px] font-medium leading-none text-slate-500">
                                  {m.department}
                                </span>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* 4th & 5th Place Honorable Mention Strip — Every Participant Visible */}
        {honorableMentions.length > 0 && (
          <div className="grid w-full shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
            {honorableMentions.map((entry) => {
              const theme = TEAM_THEMES[entry.teamNumber];
              return (
                <div
                  key={`honorable-${entry.teamNumber}`}
                  className="flex flex-col gap-1.5 rounded-2xl border border-slate-200/90 bg-[#F8FAFC] px-3.5 py-2 text-left shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-200/90 px-2 py-0.5 font-display text-[11px] font-extrabold uppercase text-slate-700">
                        {entry.place}° Lugar
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 font-display text-[11px] font-extrabold text-white",
                          theme.solidBg
                        )}
                      >
                        Equipo #{entry.teamNumber}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        ({entry.members.length}{" "}
                        {entry.members.length === 1
                          ? "integrante"
                          : "integrantes"}
                        )
                      </span>
                    </div>
                    <span className="font-display text-base font-extrabold tabular-nums text-slate-900">
                      {entry.score}{" "}
                      <span className="text-[11px] font-semibold text-slate-400">
                        pts
                      </span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {entry.members.length === 0 ? (
                      <span className="text-[11px] text-slate-400">
                        Sin integrantes asignados
                      </span>
                    ) : (
                      entry.members.map((m) => (
                        <span
                          key={m.playerId}
                          className="inline-flex items-center rounded-lg border border-slate-200/90 bg-white px-2 py-0.5 font-sans text-[11px] font-semibold leading-tight text-slate-800 xl:text-xs"
                        >
                          {m.playerName}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    );
  }

  return (
    <div
      className={cn(
        "relative z-10 mx-auto flex h-full w-full flex-col items-center justify-between gap-3 xl:gap-4",
        isExpanded ? "max-w-[1720px]" : "max-w-5xl"
      )}
    >
      {/* Live 5-Team Scoreboard — Enlarged for 77" TV, always 100% visible */}
      <div className="grid w-full shrink-0 grid-cols-5 gap-2.5 sm:gap-3 xl:gap-4">
        {TEAM_NUMBERS.map((num) => {
          const theme = TEAM_THEMES[num];
          const score =
            guessSong.teamScores[
              String(num) as "1" | "2" | "3" | "4" | "5"
            ] ?? 0;
          const isSpeaking =
            (guessSong.status === "BUZZED" || guessSong.status === "OPEN") &&
            activeSpeaker?.teamNumber === num;
          const isWinner =
            guessSong.status === "REVEALED" && guessSong.winnerTeam === num;

          return (
            <motion.div
              key={num}
              animate={
                isSpeaking || isWinner
                  ? { scale: 1.03, y: -1 }
                  : { scale: 1, y: 0 }
              }
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              className={cn(
                "relative overflow-hidden rounded-2xl border-2 px-3 py-2.5 text-center shadow-soft transition-colors sm:px-4 sm:py-3 xl:px-5 xl:py-4",
                isSpeaking || isWinner
                  ? `${theme.border} ${theme.softBg} ring-4 ${theme.ring}`
                  : "border-slate-200/90 bg-[#F8FAFC]"
              )}
            >
              <div
                className={cn(
                  "mx-auto inline-flex items-center justify-center rounded-xl px-3 py-1 font-display text-xs font-extrabold uppercase tracking-[0.06em] text-white sm:text-sm xl:text-base",
                  theme.solidBg
                )}
              >
                Equipo #{num}
              </div>
              <p className="mt-1.5 font-display text-2xl font-black tabular-nums tracking-[-0.03em] text-slate-900 sm:text-3xl xl:text-4xl 2xl:text-5xl">
                {score}
                <span className="ml-1 text-xs font-bold text-slate-400 sm:text-sm">
                  pts
                </span>
              </p>
              <p className="mt-0.5 text-xs font-semibold tabular-nums text-slate-500 sm:text-sm">
                {memberCounts[num]}{" "}
                {memberCounts[num] === 1 ? "integrante" : "integrantes"}
              </p>
            </motion.div>
          );
        })}
      </div>

      {/* Main Giant Animated Sticker Clue Card — Flex-1 fits cleanly inside remaining height */}
      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center rounded-3xl border border-slate-200/90 bg-[#F8FAFC] px-4 py-3 text-center shadow-soft sm:px-8 sm:py-4 xl:px-10 xl:py-6">
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#022C70]">
            <Music className="h-3.5 w-3.5 text-[#1D4ED8]" />
            Canción #{guessSong.currentSongIndex + 1} de{" "}
            {guessSong.songs.length}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em]",
              guessSong.status === "BUZZED"
                ? "bg-amber-100 text-amber-900"
                : guessSong.status === "OPEN"
                  ? "bg-emerald-100 text-emerald-800"
                  : guessSong.status === "REVEALED"
                    ? "bg-blue-100 text-[#022C70]"
                    : "bg-slate-200/80 text-slate-600"
            )}
          >
            {guessSong.status === "BUZZED"
              ? "✋ ¡Turno tomado!"
              : guessSong.status === "OPEN"
                ? "✋ ¡Pidan la palabra!"
                : guessSong.status === "REVEALED"
                  ? "Respuesta revelada"
                  : "Atentos a los emojis"}
          </span>
        </div>

        {/* Protagonist Panoramic (~3:1) WhatsApp-Style Animated Sticker Strip */}
        <div className="mt-3 flex min-h-0 w-full flex-1 items-center justify-center px-1 sm:px-3 xl:mt-4">
          {currentSong ? (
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
              variant="projector"
              expanded={isExpanded}
              alt={`Pista canción #${guessSong.currentSongIndex + 1}`}
            />
          ) : (
            <span className="text-6xl sm:text-8xl">🎵🎄✨</span>
          )}
        </div>

        {/* Animated Reveal of Song Title + Artist */}
        <AnimatePresence mode="wait">
          {guessSong.status === "REVEALED" && currentSong ? (
            <motion.div
              key={`reveal-${currentSong.id}`}
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: "spring", stiffness: 280, damping: 24 }}
              className="mt-3 w-full max-w-3xl shrink-0 rounded-2xl border-2 border-[#D4AF37]/70 bg-white px-5 py-3 shadow-card xl:mt-4 xl:px-7 xl:py-4"
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                {guessSong.winnerTeam && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3.5 py-0.5 font-display text-xs font-extrabold uppercase tracking-[0.12em] text-white",
                      TEAM_THEMES[guessSong.winnerTeam].solidBg
                    )}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    ¡+100 pts · Equipo #{guessSong.winnerTeam}!
                  </span>
                )}

                {syncedAudio.isPlaying && (
                  <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-bold text-[#022C70]">
                    <AnimatedEqualizer active={!syncedAudio.isMuted} />
                    <span>
                      {syncedAudio.isMuted ? "Coro silenciado" : "Sonando coro"}
                    </span>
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-0.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {syncedAudio.needsUserTap ? (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        Activar audio
                      </>
                    ) : syncedAudio.isMuted ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                        Activar sonido
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        Silenciar
                      </>
                    )}
                  </button>
                )}
              </div>

              <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-3xl xl:text-4xl 2xl:text-5xl">
                {currentSong.title}
              </h2>
              <p className="mt-0.5 text-base font-semibold text-slate-500 xl:text-xl">
                {currentSong.artist}
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="waiting-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-3 flex shrink-0 flex-col items-center gap-2 xl:mt-4"
            >
              <p className="text-sm font-medium text-slate-500 sm:text-base xl:text-lg">
                {guessSong.status === "OPEN"
                  ? "¿La sabes? Presiona «¡Pedir la Palabra!» en tu celular y cántala, dila en voz alta o escríbela."
                  : "Obsérvala con tu equipo y prepárate para pedir la palabra."}
              </p>

              {(syncedAudio.isPlaying || syncedAudio.needsUserTap) && (
                <div className="inline-flex items-center gap-2.5 rounded-full border border-blue-200 bg-white px-4 py-1 shadow-sm">
                  <AnimatedEqualizer
                    active={syncedAudio.isPlaying && !syncedAudio.isMuted}
                  />
                  <span className="font-display text-xs font-bold text-[#022C70]">
                    {syncedAudio.needsUserTap
                      ? "Audio listo"
                      : syncedAudio.isMuted
                        ? "Coro silenciado"
                        : "Reproduciendo coro"}
                  </span>
                  <button
                    type="button"
                    onClick={
                      syncedAudio.needsUserTap
                        ? syncedAudio.retryPlay
                        : syncedAudio.toggleMute
                    }
                    className="rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {syncedAudio.needsUserTap
                      ? "Reproducir"
                      : syncedAudio.isMuted
                        ? "Unmute"
                        : "Mute"}
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Real-time Highlight Banner: Who Has the Floor */}
      <div className="w-full shrink-0 min-h-[58px] xl:min-h-[72px]">
        <AnimatePresence mode="wait">
          {(guessSong.status === "BUZZED" || guessSong.status === "OPEN") &&
          activeSpeaker ? (
            <motion.div
              key={`speaker-${activeSpeaker.teamNumber}-${activeSpeaker.playerId}-${activeSpeaker.timestampMs}`}
              initial={{ opacity: 0, y: 12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: [0.95, 1.02, 1] }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
              className={cn(
                "flex flex-wrap items-center justify-center gap-3 rounded-2xl px-6 py-3.5 text-center text-white shadow-card xl:py-4",
                TEAM_THEMES[activeSpeaker.teamNumber].solidBg
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 xl:h-11 xl:w-11">
                <Hand className="h-5 w-5 xl:h-6 xl:w-6" />
              </span>
              <p className="font-display text-xl font-extrabold tracking-[-0.02em] sm:text-2xl xl:text-3xl">
                ✋ ¡{activeSpeaker.playerName} (Equipo #
                {activeSpeaker.teamNumber}) tiene la palabra!
              </p>
            </motion.div>
          ) : guessSong.status === "OPEN" ? (
            <motion.div
              key="mic-open-waiting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center justify-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-3.5 text-emerald-900"
            >
              <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-600" />
              <span className="font-display text-sm font-bold sm:text-base">
                Micrófono abierto — ¡Primer equipo en pedir la palabra responde!
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ============================================================================
// 4. RAFFLE PROJECTOR (Dynamic Carousel + Winner Celebration)
// ============================================================================

function RaffleProjectorView({
  modules,
  players,
  brand,
  soundEnabled,
  isExpanded,
}: {
  modules: PartyModulesState;
  players: PlayerItem[];
  brand: BrandAssets;
  soundEnabled: boolean;
  isExpanded: boolean;
}) {
  const { raffle } = modules;
  const [carouselName, setCarouselName] = useState<string>("");
  const [carouselDept, setCarouselDept] = useState<string>("");
  const [step, setStep] = useState(0);
  const celebratedSpinRef = useRef<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Run smooth decelerating carousel while SPINNING
  useEffect(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    if (raffle.status !== "SPINNING" || !raffle.spinId) return;

    const pool =
      raffle.candidates.length > 0
        ? raffle.candidates
        : players.map((p) => ({
            playerId: p.playerId,
            playerName: p.playerName,
            department: p.department,
          }));
    if (pool.length === 0) return;

    const scheduleMs = [
      0, 70, 140, 215, 295, 380, 470, 565, 670, 785, 910, 1050, 1200, 1370,
      1560, 1770, 2000, 2260, 2550, 2880, 3240, 3620,
    ];

    let idx = Math.floor(Math.random() * pool.length);
    scheduleMs.forEach((delay, stepIdx) => {
      const id = window.setTimeout(() => {
        const isLast = stepIdx === scheduleMs.length - 1;
        const picked =
          isLast && raffle.selectedWinner
            ? raffle.selectedWinner
            : pool[idx % pool.length];
        idx += 1 + Math.floor(Math.random() * Math.max(1, pool.length - 1));
        setCarouselName(picked.playerName);
        setCarouselDept(picked.department);
        setStep((s) => s + 1);
        if (soundEnabled) playRouletteTick(true);
      }, delay);
      timersRef.current.push(id);
    });
  }, [raffle.status, raffle.spinId, raffle.candidates, raffle.selectedWinner, players, soundEnabled]);

  useEffect(() => {
    if (
      raffle.status === "WINNER" &&
      raffle.spinId &&
      celebratedSpinRef.current !== raffle.spinId
    ) {
      celebratedSpinRef.current = raffle.spinId;
      fireWinnerConfetti("projector");
      if (soundEnabled) playWinnerFanfare(true);
    }
  }, [raffle.status, raffle.spinId, soundEnabled]);

  const activeGiftNumber = clampRaffleGiftNumber(
    raffle.currentRaffleGiftNumber
  );
  const activeGiftLabel = formatRaffleGiftLabel(activeGiftNumber);
  const customPrizeSubtitle =
    raffle.prizeName &&
    raffle.prizeName.trim().toUpperCase() !== activeGiftLabel
      ? raffle.prizeName.trim()
      : null;

  return (
    <div
      className={cn(
        "relative z-10 mx-auto flex h-full w-full flex-col items-center justify-between gap-3 text-center xl:gap-4",
        isExpanded ? "max-w-[1720px]" : "max-w-5xl"
      )}
    >
      {/* Top Giant Hero Banner (while IDLE or SPINNING) — 77" TV Scale */}
      {raffle.status !== "WINNER" ? (
        <div className="w-full shrink-0 pt-1">
          <div className="mx-auto inline-flex flex-wrap items-center justify-center gap-4 rounded-3xl border-2 border-[#D4AF37] bg-gradient-to-r from-[#C8102E] via-[#B40E29] to-[#991B1B] px-7 py-3.5 text-white shadow-card sm:px-10 sm:py-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D4AF37]/25 ring-2 ring-[#F3D57C]/70 sm:h-14 sm:w-14">
              <Gift className="h-7 w-7 text-[#FDE68A] sm:h-9 sm:w-9" />
            </span>
            <span className="font-display text-4xl font-black tracking-tight text-white md:text-6xl">
              🎁 SORTEANDO: {activeGiftLabel}
            </span>
          </div>
          {customPrizeSubtitle && (
            <p className="mt-2 font-display text-lg font-bold text-[#022C70] sm:text-xl">
              {customPrizeSubtitle}
            </p>
          )}
        </div>
      ) : (
        <div className="shrink-0" />
      )}

      {/* Center Protagonist Stage — Enlarged 440px–520px Roulette for 77" TV */}
      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
        <AnimatePresence mode="wait">
          {raffle.status === "SPINNING" ? (
            <motion.div
              key="raffle-spinning"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex w-full flex-col items-center justify-center"
            >
              <div className="relative flex h-[min(44vh,440px)] w-[min(44vh,440px)] items-center justify-center md:h-[min(50vh,520px)] md:w-[min(50vh,520px)]">
                {/* Rotating Festive Outer Wheel Ring */}
                <motion.div
                  aria-hidden="true"
                  animate={{ rotate: 360 }}
                  transition={{
                    duration: 1.8,
                    repeat: Infinity,
                    ease: "linear",
                  }}
                  className="pointer-events-none absolute inset-0 rounded-full border-[10px] border-dashed border-[#D4AF37] shadow-card"
                />
                <motion.div
                  aria-hidden="true"
                  animate={{ rotate: -360 }}
                  transition={{
                    duration: 3.2,
                    repeat: Infinity,
                    ease: "linear",
                  }}
                  className="pointer-events-none absolute inset-3 rounded-full border-4 border-dotted border-[#C8102E]/65"
                />

                {/* Top Pointer Triangle */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-3 left-1/2 z-20 h-0 w-0 -translate-x-1/2 border-x-[14px] border-t-[22px] border-x-transparent border-t-[#C8102E] drop-shadow"
                />

                {/* Inner High-Contrast Drum Display */}
                <div className="relative z-10 flex h-[84%] w-[84%] flex-col items-center justify-center overflow-hidden rounded-full border-4 border-[#022C70]/15 bg-gradient-to-b from-white via-[#F8FAFC] to-blue-50/60 px-6 text-center shadow-inner">
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#1D4ED8] sm:text-sm">
                    <Sparkles className="h-4 w-4 animate-spin" />
                    Girando · {raffle.candidates.length || players.length} boletos
                  </p>

                  <div className="mt-4 flex min-h-[120px] w-full items-center justify-center overflow-hidden">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.div
                        key={`raf-slot-${step}`}
                        initial={{ y: 48, opacity: 0.2, scale: 0.92 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: -48, opacity: 0.15, scale: 0.92 }}
                        transition={{ duration: 0.08 }}
                        className="w-full px-2 text-center"
                      >
                        <p className="break-words font-display text-3xl font-black leading-tight tracking-[-0.03em] text-slate-900 sm:text-4xl md:text-5xl">
                          {carouselName || "..."}
                        </p>
                        {carouselDept && (
                          <p className="mt-2 text-base font-semibold text-slate-500 sm:text-lg">
                            {carouselDept}
                          </p>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : raffle.status === "WINNER" && raffle.selectedWinner ? (
            <motion.div
              key={`raffle-winner-${raffle.spinId}`}
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: [0.88, 1.03, 1] }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full max-w-5xl flex-col items-center rounded-[2.25rem] border-2 border-[#D4AF37]/80 bg-gradient-to-b from-amber-50/60 via-white to-white px-8 py-7 shadow-card sm:px-12 sm:py-9"
            >
              <div className="flex items-center gap-4">
                <motion.div
                  animate={{ rotate: [0, -12, 12, -8, 8, 0] }}
                  transition={{
                    duration: 1.3,
                    repeat: Infinity,
                    repeatDelay: 1.4,
                    ease: "easeInOut",
                  }}
                  style={{ transformOrigin: "top center" }}
                  className="h-16 w-16 shrink-0 sm:h-20 sm:w-20"
                >
                  <Image
                    src={brand.christmasBell}
                    alt="Ganador de rifa"
                    width={160}
                    height={160}
                    sizes="80px"
                    draggable={false}
                    className="h-full w-full object-contain"
                  />
                </motion.div>

                <div className="inline-flex items-center gap-3 rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-r from-[#022C70] to-[#1D4ED8] px-6 py-3 text-white shadow-soft sm:px-8">
                  <Trophy className="h-8 w-8 shrink-0 text-[#FDE68A] sm:h-10 sm:w-10" />
                  <span className="font-display text-3xl font-black tracking-tight sm:text-4xl md:text-5xl">
                    🏆 GANADOR DEL {activeGiftLabel}
                  </span>
                </div>
              </div>

              <h1 className="mt-5 font-display text-5xl font-black tracking-[-0.03em] leading-[1.04] text-slate-900 sm:text-6xl xl:text-7xl">
                {raffle.selectedWinner.playerName}
              </h1>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <span className="rounded-xl border border-[#D4AF37]/50 bg-amber-50/70 px-5 py-2 text-lg font-bold text-slate-800 sm:text-xl">
                  {raffle.selectedWinner.department}
                </span>
                {customPrizeSubtitle && (
                  <span className="rounded-xl bg-[#C8102E] px-5 py-2 font-display text-lg font-bold text-white sm:text-xl">
                    {customPrizeSubtitle}
                  </span>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="raffle-idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center"
            >
              <div className="relative flex h-[min(42vh,440px)] w-[min(42vh,440px)] flex-col items-center justify-center rounded-full border-[8px] border-dashed border-[#D4AF37]/75 bg-gradient-to-b from-white via-[#F8FAFC] to-amber-50/40 px-8 text-center shadow-card md:h-[min(48vh,500px)] md:w-[min(48vh,500px)]">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-[#C8102E] ring-2 ring-[#C8102E]/20">
                  <Gift className="h-9 w-9" />
                </div>
                <h1 className="mt-4 font-display text-3xl font-black tracking-[-0.03em] text-slate-900 sm:text-4xl md:text-5xl">
                  Gran Rifa en Vivo
                </h1>
                <p className="mt-2 max-w-sm text-sm font-medium text-slate-500 sm:text-base md:text-lg">
                  Todos los asistentes conectados participan automáticamente con su boleto digital.
                </p>
                <div className="mt-5 inline-flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-2.5 shadow-2xs">
                  <Users className="h-5 w-5 text-[#022C70]" />
                  <span className="font-display text-xl font-extrabold tabular-nums text-slate-900">
                    {players.length}{" "}
                    <span className="font-sans text-base font-semibold text-slate-600">
                      {players.length === 1 ? "boleto activo" : "boletos activos"}
                    </span>
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Compact Summary Strip: Gifts #1 to #10 */}
      <div className="w-full shrink-0 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-2.5 xl:p-3">
        <div className="grid grid-cols-5 gap-1.5 xl:gap-2">
          {RAFFLE_GIFT_NUMBERS.map((num) => {
            const gw = raffle.raffleWinners?.[num];
            const isCurrent = num === activeGiftNumber;
            return (
              <div
                key={num}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition",
                  isCurrent
                    ? "border-[#C8102E] bg-red-50/75 ring-2 ring-[#C8102E]/20"
                    : gw
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "border-slate-200/70 bg-white/80"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-display text-[10px] font-extrabold tabular-nums",
                    isCurrent
                      ? "bg-[#C8102E] text-white"
                      : gw
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-500"
                  )}
                >
                  {gw ? <Check className="h-3 w-3 stroke-[3]" /> : num}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "truncate text-[10px] font-bold uppercase tracking-[0.06em]",
                      isCurrent
                        ? "text-[#C8102E]"
                        : gw
                          ? "text-emerald-800"
                          : "text-slate-400"
                    )}
                  >
                    Regalo #{num}
                  </p>
                  <p
                    className={cn(
                      "truncate text-[11px] leading-tight",
                      gw
                        ? "font-bold text-slate-900"
                        : "font-medium text-slate-400"
                    )}
                  >
                    {gw ? gw.playerName : "Pendiente"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
