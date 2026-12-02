"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  Check,
  Clock,
  Gift,
  HelpCircle,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { fireWinnerConfetti } from "@/lib/confetti";
import { playRouletteTick, playWinnerFanfare } from "@/lib/sound";
import { cn } from "@/lib/utils";
import type {
  ActiveModule,
  BrandAssets,
  PartyModulesState,
  PlayerItem,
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
}

export function ProjectorPartyStage({
  activeModule,
  modules,
  players,
  brand,
  soundEnabled,
}: ProjectorPartyStageProps) {
  if (activeModule === "TRIVIA") {
    return (
      <TriviaProjectorView
        modules={modules}
        playersCount={players.length}
      />
    );
  }
  if (activeModule === "BUZZER") {
    return <BuzzerProjectorView modules={modules} />;
  }
  if (activeModule === "POLL") {
    return <PollProjectorView modules={modules} />;
  }
  return (
    <RaffleProjectorView
      modules={modules}
      players={players}
      brand={brand}
      soundEnabled={soundEnabled}
    />
  );
}

// ============================================================================
// 1. TRIVIA PROJECTOR
// ============================================================================

function TriviaProjectorView({
  modules,
  playersCount,
}: {
  modules: PartyModulesState;
  playersCount: number;
}) {
  const { trivia } = modules;
  const question = trivia.questions[trivia.currentQuestionIndex] ?? null;
  const [remainingMs, setRemainingMs] = useState(trivia.durationSec * 1000);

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

  const top5 = useMemo(
    () =>
      Object.values(trivia.scores)
        .sort((a, b) => b.points - a.points)
        .slice(0, 5),
    [trivia.scores]
  );

  const maxPoints = top5[0]?.points || 1;
  const durationMs = Math.max(5000, trivia.durationSec * 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / durationMs) * 100));
  const secondsLeft = Math.ceil(remainingMs / 1000);

  if (trivia.status === "LEADERBOARD") {
    return (
      <motion.div
        key="trivia-leaderboard"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 flex w-full max-w-3xl flex-col items-center"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-amber-50/70 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#022C70]">
          <Trophy className="h-4 w-4 text-[#D4AF37]" />
          Podio Top 5 · Trivia en Vivo
        </div>

        <h1 className="mt-4 font-display text-4xl font-extrabold tracking-[-0.03em] text-slate-900 xl:text-5xl">
          Tabla de Posiciones
        </h1>

        {top5.length === 0 ? (
          <p className="mt-8 text-lg text-slate-400">
            Aún no hay puntajes registrados.
          </p>
        ) : (
          <div className="mt-8 w-full space-y-3">
            {top5.map((entry, idx) => {
              const barPct = Math.max(18, Math.round((entry.points / maxPoints) * 100));
              return (
                <motion.div
                  key={entry.playerId}
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.08 }}
                  className={cn(
                    "relative overflow-hidden rounded-2xl border p-4 shadow-soft",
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
                    <div className="flex min-w-0 items-center gap-4">
                      <span
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-lg font-extrabold tabular-nums",
                          idx === 0
                            ? "bg-[#022C70] text-[#F3D57C]"
                            : "bg-white border border-slate-200 text-slate-700"
                        )}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0 text-left">
                        <p className="truncate font-display text-xl font-bold tracking-[-0.02em] text-slate-900 xl:text-2xl">
                          {entry.playerName}
                        </p>
                        <p className="text-xs font-medium text-slate-500">
                          {entry.department} · {entry.correctCount}{" "}
                          {entry.correctCount === 1 ? "acierto" : "aciertos"}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 font-display text-2xl font-extrabold tabular-nums text-[#022C70] xl:text-3xl">
                      {entry.points} <span className="text-sm font-semibold text-slate-400">pts</span>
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
        className="relative z-10 flex max-w-2xl flex-col items-center text-center"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-200 bg-blue-50 text-[#1D4ED8]">
          <HelpCircle className="h-8 w-8" />
        </div>
        <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1D4ED8]">
          Pregunta {trivia.currentQuestionIndex + 1} de {trivia.questions.length}
          {question?.category ? ` · ${question.category}` : ""}
        </p>
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-0.03em] text-slate-900 xl:text-5xl">
          Trivia Corporativa Lista
        </h1>
        <p className="mt-3 text-lg text-slate-500">
          Prepara tu celular. Responde rápido para ganar hasta 1,000 puntos por pregunta.
        </p>
      </motion.div>
    );
  }

  const isReveal = trivia.status === "REVEAL";

  return (
    <motion.div
      key={`trivia-q-${question.id}-${trivia.status}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative z-10 flex w-full max-w-4xl flex-col"
    >
      {/* Meta Row: Category + Timer + Answers Counter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-full border border-slate-200 bg-[#F8FAFC] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-600">
          Pregunta {trivia.currentQuestionIndex + 1}/{trivia.questions.length} ·{" "}
          {question.category || "General"}
        </span>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 font-display text-xs font-bold tabular-nums text-[#1D4ED8]">
            <Users className="h-3.5 w-3.5" />
            {answers.length} / {playersCount} respuestas
          </span>

          {!isReveal && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-display text-sm font-extrabold tabular-nums text-white",
                secondsLeft <= 5 ? "bg-[#C8102E]" : "bg-[#022C70]"
              )}
            >
              <Clock className="h-4 w-4" />
              {secondsLeft}s
            </span>
          )}
        </div>
      </div>

      {/* Fluid Countdown Progress Bar */}
      {!isReveal && (
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-75",
              secondsLeft <= 5 ? "bg-[#C8102E]" : "bg-[#1D4ED8]"
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* Giant Editorial Question */}
      <h1 className="mt-6 text-center font-display text-3xl font-extrabold tracking-[-0.03em] leading-[1.1] text-slate-900 sm:text-4xl xl:text-5xl">
        {question.question}
      </h1>

      {/* 4 Option Cards (A, B, C, D) */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                "relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl border-2 p-5 transition-all",
                isReveal
                  ? isCorrect
                    ? "border-emerald-500 bg-emerald-50/70 shadow-card"
                    : "border-slate-200 bg-slate-50/60 opacity-50"
                  : "border-slate-200 bg-[#F8FAFC]"
              )}
            >
              <div className="flex min-w-0 items-center gap-4">
                <span
                  className={cn(
                    "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-xl font-extrabold shadow-sm",
                    isReveal && isCorrect
                      ? "bg-emerald-600 text-white"
                      : OPTION_BADGE_COLORS[idx]
                  )}
                >
                  {isReveal && isCorrect ? (
                    <Check className="h-6 w-6 stroke-[3]" />
                  ) : (
                    OPTION_LETTERS[idx]
                  )}
                </span>
                <span className="font-display text-lg font-bold tracking-[-0.01em] text-slate-900 xl:text-2xl">
                  {opt}
                </span>
              </div>

              {isReveal && (
                <div className="shrink-0 text-right">
                  <p className="font-display text-xl font-extrabold tabular-nums text-slate-900">
                    {votePct}%
                  </p>
                  <p className="text-[11px] font-semibold tabular-nums text-slate-500">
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

// ============================================================================
// 2. BUZZER PROJECTOR
// ============================================================================

function BuzzerProjectorView({ modules }: { modules: PartyModulesState }) {
  const { buzzer } = modules;
  const winner = buzzer.buzzes[0] ?? null;

  return (
    <div className="relative z-10 flex w-full max-w-3xl flex-col items-center text-center">
      <AnimatePresence mode="wait">
        {buzzer.status === "WINNER" && winner ? (
          <motion.div
            key={`buzzer-win-${winner.playerId}-${winner.timestampMs}`}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="flex w-full flex-col items-center"
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-[#C8102E] px-5 py-1.5 font-display text-xs font-bold uppercase tracking-[0.16em] text-white shadow-soft">
              <Bell className="h-4 w-4" />
              ¡Primero en responder!
            </span>

            <h1 className="mt-6 font-display text-5xl font-extrabold tracking-[-0.03em] leading-[1.04] text-slate-900 sm:text-6xl xl:text-7xl">
              {winner.playerName}
            </h1>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <span className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-1.5 text-lg font-semibold text-slate-700">
                {winner.department}
              </span>
              <span className="rounded-xl bg-[#022C70] px-4 py-1.5 font-mono text-lg font-bold tabular-nums text-white">
                +0.000s
              </span>
            </div>

            {buzzer.buzzes.length > 1 && (
              <div className="mt-8 w-full max-w-xl rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-left">
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Tiempos de reacción
                </p>
                <div className="space-y-1.5">
                  {buzzer.buzzes.slice(0, 5).map((entry, idx) => (
                    <div
                      key={entry.playerId}
                      className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2 text-sm shadow-sm"
                    >
                      <span className="font-semibold text-slate-800">
                        <span className="mr-2 font-mono text-xs text-slate-400">
                          #{idx + 1}
                        </span>
                        {entry.playerName}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          · {entry.department}
                        </span>
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#1D4ED8]">
                        +{(entry.deltaMs / 1000).toFixed(3)}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        ) : buzzer.status === "OPEN" ? (
          <motion.div
            key="buzzer-open"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center"
          >
            <motion.div
              animate={{ scale: [1, 1.07, 1] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
              className="flex h-28 w-28 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_0_40px_rgba(16,185,129,0.4)]"
            >
              <Bell className="h-14 w-14" />
            </motion.div>

            <h1 className="mt-7 font-display text-5xl font-extrabold tracking-[-0.03em] text-emerald-700 xl:text-6xl">
              ¡TIMBRE ABIERTO!
            </h1>

            {buzzer.promptText && (
              <p className="mt-4 max-w-2xl font-display text-2xl font-bold tracking-[-0.02em] text-slate-800">
                {buzzer.promptText}
              </p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="buzzer-locked"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center"
          >
            <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-slate-200 bg-[#F8FAFC] text-[#022C70]">
              <Bell className="h-11 w-11" />
            </div>
            <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Timbre Rápido
            </p>
            <h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-0.03em] text-slate-900 xl:text-5xl">
              ¡Listos! Esperando señal...
            </h1>
            {buzzer.promptText && (
              <p className="mt-4 max-w-2xl text-xl text-slate-500">
                {buzzer.promptText}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================================================
// 3. POLL PROJECTOR
// ============================================================================

function PollProjectorView({ modules }: { modules: PartyModulesState }) {
  const { poll } = modules;
  const totalVotes = useMemo(
    () => Object.values(poll.votes).reduce((acc, v) => acc + v, 0),
    [poll.votes]
  );

  const rankedOptions = useMemo(() => {
    const items = poll.options.map((label, idx) => {
      const count = poll.votes[String(idx)] ?? 0;
      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
      return { idx, label, count, pct };
    });
    if (poll.allowConnectedPlayersAsOptions) {
      return items.sort((a, b) => b.count - a.count).slice(0, 8);
    }
    return items;
  }, [poll.options, poll.votes, totalVotes, poll.allowConnectedPlayersAsOptions]);

  return (
    <div className="relative z-10 flex w-full max-w-3xl flex-col">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1D4ED8]">
          <BarChart3 className="h-3.5 w-3.5" />
          {poll.status === "OPEN" ? "Votación abierta" : "Resultados finales"}
        </span>
        <span className="font-display text-sm font-bold tabular-nums text-slate-600">
          {totalVotes} {totalVotes === 1 ? "voto" : "votos"}
        </span>
      </div>

      <h1 className="mt-5 font-display text-3xl font-extrabold tracking-[-0.03em] leading-[1.08] text-slate-900 sm:text-4xl xl:text-5xl">
        {poll.question}
      </h1>

      <div className="mt-7 space-y-3.5">
        {rankedOptions.map((item, rankIdx) => {
          const isLeader = totalVotes > 0 && rankIdx === 0 && item.count > 0;
          return (
            <div
              key={item.idx}
              className={cn(
                "rounded-2xl border p-4",
                isLeader
                  ? "border-[#1D4ED8]/50 bg-blue-50/35"
                  : "border-slate-200 bg-[#F8FAFC]"
              )}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate font-display text-lg font-bold tracking-[-0.01em] text-slate-900 xl:text-xl">
                  {item.label}
                </span>
                <div className="shrink-0 text-right">
                  <span className="font-display text-xl font-extrabold tabular-nums text-[#022C70] xl:text-2xl">
                    {item.pct}%
                  </span>
                  <span className="ml-2 font-mono text-xs font-semibold tabular-nums text-slate-500">
                    ({item.count})
                  </span>
                </div>
              </div>
              <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${item.pct}%` }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                  className={cn(
                    "h-full rounded-full",
                    isLeader ? "bg-[#022C70]" : "bg-[#1D4ED8]"
                  )}
                />
              </div>
            </div>
          );
        })}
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
}: {
  modules: PartyModulesState;
  players: PlayerItem[];
  brand: BrandAssets;
  soundEnabled: boolean;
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

  return (
    <div className="relative z-10 flex w-full max-w-3xl flex-col items-center text-center">
      <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-amber-50/70 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#022C70]">
        <Gift className="h-4 w-4 text-[#C8102E]" />
        {raffle.prizeName}
      </span>

      <AnimatePresence mode="wait">
        {raffle.status === "SPINNING" ? (
          <motion.div
            key="raffle-spinning"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="mt-7 flex w-full flex-col items-center"
          >
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#1D4ED8]">
              <Sparkles className="h-4 w-4 animate-spin" />
              Sorteando entre {raffle.candidates.length || players.length} participantes...
            </p>

            <div className="mt-5 flex h-44 w-full max-w-2xl items-center justify-center overflow-hidden rounded-3xl border-2 border-[#D4AF37]/65 bg-[#F8FAFC] px-6 shadow-inner">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={`raf-slot-${step}`}
                  initial={{ y: 38, opacity: 0.25 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -38, opacity: 0.2 }}
                  transition={{ duration: 0.08 }}
                  className="text-center"
                >
                  <p className="font-display text-4xl font-extrabold tracking-[-0.03em] text-slate-900 xl:text-5xl">
                    {carouselName || "..."}
                  </p>
                  {carouselDept && (
                    <p className="mt-1 text-base font-medium text-slate-500">
                      {carouselDept}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        ) : raffle.status === "WINNER" && raffle.selectedWinner ? (
          <motion.div
            key={`raffle-winner-${raffle.spinId}`}
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: [0.88, 1.04, 1] }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 flex flex-col items-center"
          >
            <motion.div
              animate={{ rotate: [0, -12, 12, -8, 8, 0] }}
              transition={{
                duration: 1.3,
                repeat: Infinity,
                repeatDelay: 1.4,
                ease: "easeInOut",
              }}
              style={{ transformOrigin: "top center" }}
              className="h-24 w-24"
            >
              <Image
                src={brand.christmasBell}
                alt="Ganador de rifa"
                width={180}
                height={180}
                sizes="96px"
                draggable={false}
                className="h-full w-full object-contain"
              />
            </motion.div>

            <p className="mt-4 font-display text-xs font-bold uppercase tracking-[0.2em] text-[#C8102E]">
              ¡Ganador del Sorteo!
            </p>
            <h1 className="mt-2 font-display text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-slate-900 sm:text-6xl xl:text-7xl">
              {raffle.selectedWinner.playerName}
            </h1>
            <p className="mt-3 rounded-xl border border-[#D4AF37]/50 bg-amber-50/50 px-5 py-2 text-lg font-semibold text-slate-700">
              {raffle.selectedWinner.department}
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="raffle-idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-8 flex flex-col items-center"
          >
            <h1 className="font-display text-4xl font-extrabold tracking-[-0.03em] text-slate-900 xl:text-5xl">
              Gran Rifa en Vivo
            </h1>
            <p className="mt-3 text-lg text-slate-500">
              Todos los asistentes conectados participan automáticamente con su boleto digital.
            </p>
            <div className="mt-7 inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-5 py-2.5">
              <Users className="h-5 w-5 text-[#022C70]" />
              <span className="font-display text-lg font-bold tabular-nums text-slate-900">
                {players.length}{" "}
                <span className="font-sans text-base font-medium text-slate-600">
                  {players.length === 1 ? "boleto activo" : "boletos activos"}
                </span>
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
