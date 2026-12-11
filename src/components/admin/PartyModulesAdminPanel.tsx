"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dices,
  Eye,
  EyeOff,
  Gift,
  GripVertical,
  Hand,
  HelpCircle,
  History,
  Loader2,
  Lock,
  Music,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Unlock,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { AnimatedSongSticker } from "@/components/AnimatedSongSticker";
import {
  RAFFLE_GIFT_NUMBERS,
  TEAM_NUMBERS,
  TEAM_THEMES,
  clampRaffleGiftNumber,
  formatRaffleGiftLabel,
} from "@/lib/partyDefaults";
import {
  playSongCelebration,
  preloadSongAudio,
  stopSongCelebration,
} from "@/lib/songSynth";
import {
  compareTriviaScores,
  formatTriviaTimeSec,
} from "@/lib/triviaQuestions";
import { cn } from "@/lib/utils";
import type {
  ActiveModule,
  GuessSongItem,
  PartyModulesState,
  PlayerItem,
  SongAuditAction,
  TeamNumber,
  TriviaQuestion,
} from "@/types/game";

interface PartyModulesAdminPanelProps {
  activeModule: Exclude<ActiveModule, "LOTERIA">;
  modules: PartyModulesState;
  players: PlayerItem[];
  busy: boolean;
  onAdminAction: (payload: Record<string, unknown>) => Promise<void>;
}

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

function GuidedStepBar({
  steps,
  activeStep,
}: {
  steps: [string, string, string];
  activeStep: 1 | 2 | 3;
}) {
  return (
    <div className="mb-5 grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-1.5">
      {steps.map((label, idx) => {
        const num = (idx + 1) as 1 | 2 | 3;
        const isCurrent = num === activeStep;
        const isDone = num < activeStep;
        return (
          <div
            key={label}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition",
              isCurrent
                ? "bg-white text-[#022C70] shadow-sm ring-1 ring-[#1D4ED8]/20"
                : isDone
                  ? "text-emerald-700"
                  : "text-slate-400"
            )}
          >
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-bold tabular-nums",
                isCurrent
                  ? "bg-[#1D4ED8] text-white"
                  : isDone
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-500"
              )}
            >
              {isDone ? <Check className="h-3 w-3 stroke-[3]" /> : num}
            </span>
            <span className="truncate font-display">{label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function PartyModulesAdminPanel({
  activeModule,
  modules,
  players,
  busy,
  onAdminAction,
}: PartyModulesAdminPanelProps) {
  if (activeModule === "TRIVIA") {
    return (
      <TriviaAdminSection
        modules={modules}
        playersCount={players.length}
        busy={busy}
        onAdminAction={onAdminAction}
      />
    );
  }
  if (activeModule === "GUESS_SONG") {
    return (
      <GuessSongAdminSection
        modules={modules}
        players={players}
        busy={busy}
        onAdminAction={onAdminAction}
      />
    );
  }
  return (
    <RaffleAdminSection
      modules={modules}
      players={players}
      busy={busy}
      onAdminAction={onAdminAction}
    />
  );
}

// ============================================================================
// 1. TRIVIA ADMIN
// ============================================================================

const TRIVIA_TIME_PRESETS = [10, 15, 20, 30, 45] as const;

interface TriviaQuestionDraft {
  question: string;
  category: string;
  timeLimitSec?: number | null;
  options: [string, string, string, string];
  correctIndex: number;
  isBonus?: boolean;
}

function TriviaQuestionForm({
  initial,
  globalDefaultSeconds,
  submitLabel,
  busy,
  onCancel,
  onSubmit,
}: {
  initial: TriviaQuestionDraft;
  globalDefaultSeconds: number;
  submitLabel: string;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (draft: TriviaQuestionDraft) => Promise<void>;
}) {
  const [question, setQuestion] = useState(initial.question);
  const [category, setCategory] = useState(initial.category);
  const [timeLimitInput, setTimeLimitInput] = useState(
    initial.timeLimitSec ? String(initial.timeLimitSec) : ""
  );
  const [options, setOptions] = useState<[string, string, string, string]>([
    ...initial.options,
  ] as [string, string, string, string]);
  const [correctIndex, setCorrectIndex] = useState(initial.correctIndex);
  const [isBonus, setIsBonus] = useState(Boolean(initial.isBonus));

  const parsedCustomTime =
    timeLimitInput.trim() !== "" && Number.isFinite(Number(timeLimitInput))
      ? Math.max(5, Math.min(120, Math.floor(Number(timeLimitInput))))
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || options.some((o) => !o.trim())) return;
    await onSubmit({
      question: question.trim(),
      category: category.trim() || (isBonus ? "Pregunta Bonus" : "Cultura Tritech"),
      timeLimitSec: parsedCustomTime,
      options: options.map((o) => o.trim()) as [string, string, string, string],
      correctIndex,
      isBonus,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            Pregunta
          </label>
          <input
            type="text"
            required
            maxLength={260}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Escribe la pregunta de Trivia..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            Categoría
          </label>
          <input
            type="text"
            maxLength={48}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Cultura Tritech"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            Tiempo fijo (s) · opcional
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={5}
              max={120}
              value={timeLimitInput}
              onChange={(e) => setTimeLimitInput(e.target.value)}
              placeholder={`Global (${globalDefaultSeconds}s)`}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-center font-mono text-sm font-bold tabular-nums text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
            />
            {timeLimitInput.trim() !== "" && (
              <button
                type="button"
                onClick={() => setTimeLimitInput("")}
                title="Usar tiempo global"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 hover:bg-slate-50 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
          Opciones A–D (haz clic en la letra para marcar la correcta)
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCorrectIndex(idx)}
                title={`Marcar opción ${OPTION_LETTERS[idx]} como respuesta correcta`}
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-display text-xs font-bold transition",
                  correctIndex === idx
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                )}
              >
                {correctIndex === idx ? (
                  <Check className="h-4 w-4 stroke-[3]" />
                ) : (
                  OPTION_LETTERS[idx]
                )}
              </button>
              <input
                type="text"
                required
                maxLength={140}
                value={opt}
                onChange={(e) => {
                  const next = [...options] as [string, string, string, string];
                  next[idx] = e.target.value;
                  setOptions(next);
                }}
                placeholder={`Opción ${OPTION_LETTERS[idx]}`}
                className={cn(
                  "w-full rounded-xl border bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none",
                  correctIndex === idx
                    ? "border-emerald-300 ring-1 ring-emerald-500/20"
                    : "border-slate-200"
                )}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[11px] font-medium text-slate-500">
            Respuesta correcta:{" "}
            <strong className="text-emerald-700">
              Opción {OPTION_LETTERS[correctIndex]}
            </strong>{" "}
            · Límite:{" "}
            <strong className="text-slate-700">
              {parsedCustomTime
                ? `${parsedCustomTime}s (fijo)`
                : `${globalDefaultSeconds}s (global)`}
            </strong>
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            <input
              type="checkbox"
              checked={isBonus}
              onChange={(e) => setIsBonus(e.target.checked)}
              className="h-3.5 w-3.5 accent-amber-600"
            />
            ★ Pregunta Bonus
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#022C70] px-4 py-1.5 font-display text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}

function TriviaAdminSection({
  modules,
  playersCount,
  busy,
  onAdminAction,
}: {
  modules: PartyModulesState;
  playersCount: number;
  busy: boolean;
  onAdminAction: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { trivia } = modules;
  const currentQ = trivia.questions[trivia.currentQuestionIndex] ?? null;
  const currentAnswers = currentQ
    ? Object.values(trivia.answersByQuestion[currentQ.id] ?? {})
    : [];
  const playedSet = useMemo(
    () => new Set(trivia.playedQuestionIds ?? []),
    [trivia.playedQuestionIds]
  );
  const isCurrentPlayed = Boolean(currentQ && playedSet.has(currentQ.id));
  const isStartLocked =
    isCurrentPlayed &&
    (trivia.status === "IDLE" ||
      trivia.status === "REVEAL" ||
      trivia.status === "LEADERBOARD");
  const unplayedCount = useMemo(
    () => trivia.questions.filter((q) => !playedSet.has(q.id)).length,
    [trivia.questions, playedSet]
  );
  const allQuestionsPlayed =
    trivia.questions.length > 0 && unplayedCount === 0;
  const allDoneAndRevealed =
    allQuestionsPlayed && trivia.status !== "QUESTION";

  const globalDefaultSeconds = trivia.triviaDefaultSeconds ?? 20;
  const effectiveCurrentSeconds = currentQ?.timeLimitSec ?? globalDefaultSeconds;
  const [globalSecondsInput, setGlobalSecondsInput] = useState(
    String(globalDefaultSeconds)
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRestoreDefaults, setConfirmRestoreDefaults] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setGlobalSecondsInput(String(globalDefaultSeconds));
  }, [globalDefaultSeconds]);

  const handleSaveGlobalSeconds = async (rawVal: number) => {
    const clamped = Math.max(5, Math.min(120, Math.floor(rawVal) || 20));
    setGlobalSecondsInput(String(clamped));
    if (clamped === globalDefaultSeconds) return;
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "SET_TRIVIA_DEFAULT_SECONDS",
      triviaDefaultSeconds: clamped,
    });
    flashNotice(`Tiempo global de Trivia actualizado a ${clamped}s.`);
  };

  const handleUnlockQuestion = async (questionId: string) => {
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "UNLOCK_TRIVIA_QUESTION",
      questionId,
    });
    flashNotice("Pregunta desbloqueada. Ya puedes volver a proyectarla.");
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const flashNotice = (msg: string) => {
    setSaveNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setSaveNotice(null);
    }, 3200);
  };

  const topScores = useMemo(() => {
    const source =
      trivia.officialLeaderboard ?? Object.values(trivia.scores);
    return [...source].sort(compareTriviaScores).slice(0, 8);
  }, [trivia.officialLeaderboard, trivia.scores]);

  const handleAddQuestion = async (draft: TriviaQuestionDraft) => {
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "ADD_QUESTION",
      question: draft,
    });
    setShowAddForm(false);
    flashNotice("Pregunta agregada y guardada en DynamoDB.");
  };

  const handleUpdateQuestion = async (
    questionId: string,
    draft: TriviaQuestionDraft
  ) => {
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "UPDATE_QUESTION",
      questionId,
      question: { id: questionId, ...draft },
    });
    setEditingQuestionId(null);
    flashNotice("Pregunta actualizada en tiempo real.");
  };

  const handleDeleteQuestion = async (questionId: string) => {
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "DELETE_QUESTION",
      questionId,
    });
    setConfirmDeleteId(null);
    if (editingQuestionId === questionId) setEditingQuestionId(null);
    flashNotice("Pregunta eliminada del banco.");
  };

  const handleReorder = async (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= trivia.questions.length ||
      toIndex >= trivia.questions.length
    ) {
      return;
    }
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "REORDER_QUESTIONS",
      fromIndex,
      toIndex,
    });
    flashNotice("Orden de preguntas actualizado.");
  };

  const handleRestoreDefaults = async () => {
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "RESTORE_DEFAULT_QUESTIONS",
    });
    setConfirmRestoreDefaults(false);
    setEditingQuestionId(null);
    setShowAddForm(false);
    flashNotice(
      "Banco restaurado a las 13 preguntas por defecto (10 corporativas + 3 Bonus)."
    );
  };

  const openEditQuestion = (q: TriviaQuestion) => {
    setShowAddForm(false);
    setConfirmDeleteId(null);
    setEditingQuestionId((prev) => (prev === q.id ? null : q.id));
  };

  return (
    <div className="space-y-6">
      {/* Active Question Live Control Card */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-[-0.02em] text-slate-900">
                Dirección de Trivia en Vivo
              </h2>
              <p className="text-xs tabular-nums text-slate-500">
                Pregunta {trivia.currentQuestionIndex + 1} de{" "}
                {trivia.questions.length} · Proyectadas:{" "}
                <span className="font-semibold text-emerald-700">
                  {trivia.questions.length - unplayedCount}/
                  {trivia.questions.length}
                </span>{" "}
                · Estado:{" "}
                <span className="font-semibold text-[#022C70]">
                  {trivia.triviaPodiumRevealed ? "PODIO FINAL" : trivia.status}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Editable Global Countdown Selector (Quick Presets + 5..120 Numeric Input) */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1">
              <span className="inline-flex items-center gap-1 px-1.5 text-[11px] font-semibold text-slate-500">
                <Clock className="h-3.5 w-3.5 text-[#1D4ED8]" />
                Segundos:
              </span>
              {TRIVIA_TIME_PRESETS.map((preset) => {
                const isSelected = globalDefaultSeconds === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={busy}
                    onClick={() => handleSaveGlobalSeconds(preset)}
                    className={cn(
                      "rounded-lg px-2 py-1 font-mono text-[11px] font-bold tabular-nums transition disabled:opacity-50",
                      isSelected
                        ? "bg-[#1D4ED8] text-white shadow-xs"
                        : "bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-blue-50 hover:text-[#1D4ED8]"
                    )}
                  >
                    {preset}s
                  </button>
                );
              })}
              <input
                type="number"
                min={5}
                max={120}
                disabled={busy}
                aria-label="Segundos globales de Trivia (5 a 120)"
                value={globalSecondsInput}
                onChange={(e) => setGlobalSecondsInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number(globalSecondsInput);
                  if (Number.isFinite(parsed)) {
                    void handleSaveGlobalSeconds(parsed);
                  } else {
                    setGlobalSecondsInput(String(globalDefaultSeconds));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const parsed = Number(globalSecondsInput);
                    if (Number.isFinite(parsed)) {
                      void handleSaveGlobalSeconds(parsed);
                    }
                  }
                }}
                className="ml-0.5 w-14 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs font-bold tabular-nums text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onAdminAction({
                  action: "TRIVIA_ACTION",
                  subAction: "RESET_TRIVIA",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar puntajes
            </button>
          </div>
        </div>

        {currentQ && (
          <div className="mt-5">
            <GuidedStepBar
              steps={[
                "1. Preparar",
                "2. Lanzar en Vivo",
                "3. Revelar Resultado",
              ]}
              activeStep={
                trivia.status === "IDLE"
                  ? 1
                  : trivia.status === "QUESTION"
                    ? 2
                    : 3
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {currentQ.isBonus && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37] bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.1em] text-amber-800">
                    ★ BONUS · 2× PUNTOS
                  </span>
                )}
                {isCurrentPlayed && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    ✓ Proyectada
                  </span>
                )}
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-600">
                  {currentQ.category || "Cultura Tritech"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-slate-600">
                  <Clock className="h-3 w-3 text-[#1D4ED8]" />
                  {effectiveCurrentSeconds}s
                  {currentQ.timeLimitSec ? " (fijo)" : ""}
                </span>
              </div>
              <span className="font-display text-xs font-bold tabular-nums text-[#1D4ED8]">
                {currentAnswers.length} / {playersCount} respuestas recibidas
              </span>
            </div>

            <h3 className="mt-2.5 font-display text-xl font-bold tracking-[-0.02em] text-slate-900">
              {currentQ.question}
            </h3>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {currentQ.options.map((opt, idx) => {
                const isCorrect = idx === currentQ.correctIndex;
                const count = currentAnswers.filter(
                  (a) => a.optionIndex === idx
                ).length;
                return (
                  <div
                    key={idx}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm",
                      isCorrect
                        ? "border-emerald-300 bg-emerald-50/70 text-emerald-950"
                        : "border-slate-200 bg-[#F8FAFC] text-slate-700"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-display text-xs font-bold",
                          isCorrect
                            ? "bg-emerald-600 text-white"
                            : "border border-slate-200 bg-white text-slate-600"
                        )}
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="truncate font-medium">{opt}</span>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-slate-500">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Banner when all questions have been played and last one revealed */}
            {allDoneAndRevealed && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#D4AF37]/80 bg-gradient-to-r from-amber-50 via-emerald-50/70 to-amber-50 px-4 py-3.5">
                <div>
                  <p className="font-display text-sm font-extrabold text-slate-900">
                    ✅ Todas las preguntas han sido proyectadas
                  </p>
                  <p className="text-xs text-slate-600">
                    Proyecta el Podio Final Olímpico (Top 3) con desempate
                    exacto por velocidad en /proyector y celulares.
                  </p>
                </div>
                {trivia.triviaPodiumRevealed ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAdminAction({
                        action: "TRIVIA_ACTION",
                        subAction: "HIDE_TRIVIA_PODIUM",
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-xl border-2 border-[#022C70] bg-white px-4 py-2 font-display text-xs font-extrabold text-[#022C70] shadow-soft transition hover:bg-blue-50 disabled:opacity-50"
                  >
                    ↩ Volver a Preguntas
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAdminAction({
                        action: "TRIVIA_ACTION",
                        subAction: "SHOW_TRIVIA_PODIUM",
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-600 px-5 py-2.5 font-display text-xs font-extrabold text-white shadow-soft transition hover:brightness-105 disabled:opacity-50"
                  >
                    <Trophy className="h-4 w-4" />
                    🏆 Proyectar Podio Final (Top 3)
                  </button>
                )}
              </div>
            )}

            {/* Stage Flow Buttons */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy || isStartLocked}
                onClick={() =>
                  onAdminAction({
                    action: "TRIVIA_ACTION",
                    subAction: "START_QUESTION",
                    questionIndex: trivia.currentQuestionIndex,
                    durationSec: effectiveCurrentSeconds,
                  })
                }
                title={
                  isStartLocked
                    ? "Esta pregunta ya fue proyectada. Usa 'Desbloquear' si deseas proyectarla de nuevo."
                    : `Lanzar esta pregunta en vivo ahora (${effectiveCurrentSeconds}s)`
                }
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-display text-xs font-bold transition disabled:cursor-not-allowed",
                  isStartLocked
                    ? "border border-slate-200 bg-slate-100 text-slate-500"
                    : "bg-[#1D4ED8] text-white hover:bg-[#022C70] disabled:opacity-50"
                )}
              >
                {isStartLocked ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    🔒 Ya proyectada
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Iniciar Pregunta ({effectiveCurrentSeconds}s)
                  </>
                )}
              </button>

              {isStartLocked && currentQ && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleUnlockQuestion(currentQ.id)}
                  title="Desbloquear esta pregunta para poder proyectarla nuevamente"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 font-display text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                >
                  <Unlock className="h-3.5 w-3.5 text-amber-700" />
                  🔓 Desbloquear
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAdminAction({
                    action: "TRIVIA_ACTION",
                    subAction: "REVEAL_ANSWER",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-display text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Eye className="h-3.5 w-3.5" />
                Mostrar Respuesta
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAdminAction({
                    action: "TRIVIA_ACTION",
                    subAction: "SHOW_LEADERBOARD",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[#022C70] px-4 py-2.5 font-display text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                <Trophy className="h-3.5 w-3.5" />
                Ver Tabla de Posiciones
              </button>

              {!allDoneAndRevealed && (
                <button
                  type="button"
                  disabled={busy || unplayedCount === 0}
                  onClick={() =>
                    onAdminAction({
                      action: "TRIVIA_ACTION",
                      subAction: "NEXT_QUESTION",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-display text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-45"
                >
                  Siguiente Pregunta
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              {!allDoneAndRevealed &&
                (trivia.triviaPodiumRevealed ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAdminAction({
                        action: "TRIVIA_ACTION",
                        subAction: "HIDE_TRIVIA_PODIUM",
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#022C70] bg-white px-4 py-2.5 font-display text-xs font-extrabold text-[#022C70] transition hover:bg-blue-50 disabled:opacity-50"
                  >
                    ↩ Ocultar Podio Final
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || topScores.length === 0}
                    onClick={() =>
                      onAdminAction({
                        action: "TRIVIA_ACTION",
                        subAction: "SHOW_TRIVIA_PODIUM",
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-600 px-4 py-2.5 font-display text-xs font-extrabold text-white shadow-soft transition hover:brightness-105 disabled:opacity-45"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    🏆 Proyectar Podio Final (Top 3)
                  </button>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* Top Scores Snapshot */}
      {topScores.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Tabla de Posiciones Actual · Desempate por Velocidad
            </h3>
            <span className="text-[11px] font-medium text-slate-400">
              Puntos → Aciertos → Menor tiempo
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {topScores.map((s, idx) => (
              <div
                key={s.playerId}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#022C70] font-display text-xs font-bold tabular-nums text-white">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {s.playerName}
                    </p>
                    <p className="flex flex-wrap items-center gap-1.5 truncate text-[11px] text-slate-500">
                      <span className="truncate">{s.department}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        {s.correctCount}/{trivia.questions.length}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-emerald-700 tabular-nums">
                        <Clock className="h-3 w-3" />
                        {formatTriviaTimeSec(s.totalCorrectTimeMs)}
                      </span>
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-display text-sm font-bold tabular-nums text-[#1D4ED8]">
                  {s.points.toLocaleString("es-GT")} pts
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Question Bank + Full CRUD & Reorder Editor */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Banco de Preguntas ({trivia.questions.length})
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                En vivo · DynamoDB
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Edita, agrega, elimina o arrastra/reordena preguntas. Los cambios se sincronizan al instante con el Proyector y celulares.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {confirmRestoreDefaults ? (
              <div className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-amber-900">
                  ¿Restaurar 13 por defecto?
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRestoreDefaults}
                  className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  Sí
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmRestoreDefaults(false)}
                  className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmRestoreDefaults(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restaurar preguntas por defecto
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditingQuestionId(null);
                setShowAddForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#022C70] px-3.5 py-2 font-display text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva pregunta
            </button>
          </div>
        </div>

        {saveNotice && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{saveNotice}</span>
          </div>
        )}

        {showAddForm && (
          <div className="mt-4">
            <TriviaQuestionForm
              initial={{
                question: "",
                category: "Cultura Tritech",
                timeLimitSec: null,
                options: ["", "", "", ""],
                correctIndex: 0,
              }}
              globalDefaultSeconds={globalDefaultSeconds}
              submitLabel="Agregar pregunta"
              busy={busy}
              onCancel={() => setShowAddForm(false)}
              onSubmit={handleAddQuestion}
            />
          </div>
        )}

        <ul className="mt-4 space-y-2">
          {trivia.questions.map((q, idx) => {
            const isActive = idx === trivia.currentQuestionIndex;
            const isPlayed = playedSet.has(q.id);
            const isEditing = editingQuestionId === q.id;
            const isConfirmingDelete = confirmDeleteId === q.id;
            const isDragTarget =
              dragIndex !== null && dragOverIndex === idx && dragIndex !== idx;

            return (
              <li
                key={q.id}
                draggable={!busy && !isEditing}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = dragIndex;
                  setDragIndex(null);
                  setDragOverIndex(null);
                  if (from !== null && from !== idx) {
                    void handleReorder(from, idx);
                  }
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={cn(
                  "rounded-2xl border p-3 transition",
                  isDragTarget
                    ? "border-[#1D4ED8] bg-blue-50/70 ring-2 ring-[#1D4ED8]/25"
                    : isActive
                      ? "border-[#1D4ED8] bg-blue-50/55 ring-1 ring-[#1D4ED8]/20"
                      : isPlayed
                        ? "border-emerald-200/80 bg-emerald-50/30"
                        : "border-slate-200/80 bg-[#F8FAFC]/60 hover:border-slate-300/80 hover:bg-white"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      title="Arrastra para reordenar"
                      className="hidden cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing sm:inline-flex"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onAdminAction({
                          action: "TRIVIA_ACTION",
                          subAction: "SELECT_QUESTION",
                          questionIndex: idx,
                        })
                      }
                      title="Seleccionar esta pregunta para prepararla"
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums",
                          isActive
                            ? "bg-[#1D4ED8] text-white"
                            : isPlayed
                              ? "bg-emerald-600 text-white"
                              : "border border-slate-200 bg-white text-slate-600"
                        )}
                      >
                        {isPlayed ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isPlayed && (
                            <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              ✓ Proyectada
                            </span>
                          )}
                          {q.isBonus && (
                            <span className="shrink-0 rounded-md border border-[#D4AF37]/80 bg-amber-50 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-amber-800">
                              ★ BONUS 2×
                            </span>
                          )}
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {q.question}
                          </p>
                        </div>
                        <p className="truncate text-[11px] text-slate-500">
                          {q.category || "Cultura Tritech"} ·{" "}
                          <span className="font-mono font-semibold text-slate-600">
                            {q.timeLimitSec
                              ? `${q.timeLimitSec}s (fijo)`
                              : `${globalDefaultSeconds}s`}
                          </span>{" "}
                          · Correcta:{" "}
                          <span className="font-semibold text-emerald-700">
                            {OPTION_LETTERS[q.correctIndex]} (
                            {q.options[q.correctIndex]})
                          </span>
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Row Action Controls: Launch (locked if played) + Unlock, Reorder Up/Down, Edit, Delete */}
                  <div className="flex shrink-0 items-center gap-1">
                    {isPlayed ? (
                      <>
                        <span
                          title="Ya proyectada"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400"
                        >
                          <Lock className="h-3.5 w-3.5" />
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleUnlockQuestion(q.id)}
                          title="Desbloquear esta pregunta para poder proyectarla de nuevo"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 text-amber-800 transition hover:bg-amber-100 disabled:opacity-40"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onAdminAction({
                            action: "TRIVIA_ACTION",
                            subAction: "START_QUESTION",
                            questionIndex: idx,
                            durationSec: q.timeLimitSec ?? globalDefaultSeconds,
                          })
                        }
                        title={`Iniciar esta pregunta en vivo ahora (${q.timeLimitSec ?? globalDefaultSeconds}s)`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-[#1D4ED8] transition hover:bg-[#1D4ED8] hover:text-white disabled:opacity-40"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy || idx === 0}
                      onClick={() => handleReorder(idx, idx - 1)}
                      title="Subir orden"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-900 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={busy || idx === trivia.questions.length - 1}
                      onClick={() => handleReorder(idx, idx + 1)}
                      title="Bajar orden"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-900 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEditQuestion(q)}
                      title="Editar pregunta"
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:opacity-40",
                        isEditing
                          ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                          : "border-slate-200 bg-white text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-[#1D4ED8]"
                      )}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    {trivia.questions.length > 1 &&
                      (isConfirmingDelete ? (
                        <div className="flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-1.5 py-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteQuestion(q.id)}
                            className="rounded-md bg-[#C8102E] px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700"
                          >
                            Borrar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="p-0.5 text-slate-500 hover:text-slate-700"
                            title="Cancelar"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditingQuestionId(null);
                            setConfirmDeleteId(q.id);
                          }}
                          title="Eliminar pregunta"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ))}
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-3">
                    <TriviaQuestionForm
                      key={q.id}
                      initial={{
                        question: q.question,
                        category: q.category || "Cultura Tritech",
                        timeLimitSec: q.timeLimitSec ?? null,
                        options: [...q.options] as [
                          string,
                          string,
                          string,
                          string,
                        ],
                        correctIndex: q.correctIndex,
                        isBonus: Boolean(q.isBonus),
                      }}
                      globalDefaultSeconds={globalDefaultSeconds}
                      submitLabel="Guardar cambios"
                      busy={busy}
                      onCancel={() => setEditingQuestionId(null)}
                      onSubmit={(draft) => handleUpdateQuestion(q.id, draft)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

// ============================================================================
// 2. ADIVINA LA CANCIÓN ADMIN (Equipos 1 al 5 + 12 Canciones + Cola en Vivo)
// ============================================================================

function AdminAudioEqualizer() {
  return (
    <span
      className="inline-flex h-3.5 items-end gap-[2px]"
      aria-hidden="true"
    >
      <span className="h-3 w-[2.5px] animate-pulse rounded-full bg-[#1D4ED8]" />
      <span
        className="h-2 w-[2.5px] animate-pulse rounded-full bg-[#1D4ED8]"
        style={{ animationDelay: "120ms" }}
      />
      <span
        className="h-3.5 w-[2.5px] animate-pulse rounded-full bg-[#1D4ED8]"
        style={{ animationDelay: "240ms" }}
      />
      <span
        className="h-2.5 w-[2.5px] animate-pulse rounded-full bg-[#1D4ED8]"
        style={{ animationDelay: "360ms" }}
      />
    </span>
  );
}

const AUDIT_ACTION_META: Record<
  SongAuditAction,
  { label: string; className: string }
> = {
  OPENED: {
    label: "Abierta",
    className: "bg-blue-50 text-[#1D4ED8] border-blue-200",
  },
  BUZZED: {
    label: "Pidió palabra",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  REJECTED: {
    label: "Falló / Reabierta",
    className: "bg-red-50 text-[#C8102E] border-red-200",
  },
  REVEALED: {
    label: "Revelada",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  POINTS_ADJUSTED: {
    label: "Ajuste manual",
    className: "bg-violet-50 text-violet-800 border-violet-200",
  },
  RESET: {
    label: "Reinicio",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

function GuessSongAdminSection({
  modules,
  players,
  busy,
  onAdminAction,
}: {
  modules: PartyModulesState;
  players: PlayerItem[];
  busy: boolean;
  onAdminAction: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { guessSong } = modules;
  const currentSong = guessSong.songs[guessSong.currentSongIndex] ?? null;
  const activeSpeaker = guessSong.buzzedBy ?? guessSong.buzzQueue[0] ?? null;
  const blockedTeams =
    guessSong.blockedTeamsForCurrentSong ?? guessSong.dismissedTeams ?? [];
  const auditLog = useMemo(
    () => [...(guessSong.songAuditLog ?? [])].reverse(),
    [guessSong.songAuditLog]
  );

  const [playingSongId, setPlayingSongId] = useState<number | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [inspectedTeam, setInspectedTeam] = useState<TeamNumber | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);

  // Silently preload the selected song on the admin laptop too for instant playback
  useEffect(() => {
    if (currentSong) {
      preloadSongAudio(currentSong.id, currentSong.audioUrl);
    }
  }, [currentSong]);

  // Stop local audio when leaving the Guess Song panel
  useEffect(() => {
    return () => {
      stopSongCelebration();
    };
  }, []);

  const triggerAdminAudio = (song: GuessSongItem) => {
    setAudioNotice(null);
    setPlayingSongId(song.id);
    // Synchronous call directly inside onClick preserves browser user-gesture audio unlock
    void playSongCelebration(song.id, song.audioUrl, {
      forceUnmute: true,
      maxDurationMs: 20_000,
      onStart: () => {
        setPlayingSongId(song.id);
      },
      onEnd: () => {
        setPlayingSongId((prev) => (prev === song.id ? null : prev));
      },
      onBlocked: (reason) => {
        setPlayingSongId(null);
        setAudioNotice(reason);
      },
      onError: () => {
        setPlayingSongId((prev) => (prev === song.id ? null : prev));
        setAudioNotice(
          "No se pudo cargar el archivo MP3; usando sintetizador de respaldo."
        );
      },
    });
  };

  const stopAdminAudio = () => {
    stopSongCelebration();
    setPlayingSongId(null);
    setAudioNotice(null);
  };

  const { teamMembers, unassignedPlayers } = useMemo(() => {
    const counts: Record<TeamNumber, PlayerItem[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
    };
    const unassigned: PlayerItem[] = [];
    for (const p of players) {
      if (p.teamNumber && p.teamNumber >= 1 && p.teamNumber <= 5) {
        counts[p.teamNumber].push(p);
      } else {
        unassigned.push(p);
      }
    }
    return { teamMembers: counts, unassignedPlayers: unassigned };
  }, [players]);

  const totalAssigned = useMemo(
    () =>
      TEAM_NUMBERS.reduce((acc, num) => acc + teamMembers[num].length, 0),
    [teamMembers]
  );

  const hasAnyTeamScore = useMemo(
    () =>
      TEAM_NUMBERS.some(
        (num) =>
          (guessSong.teamScores[String(num) as "1" | "2" | "3" | "4" | "5"] ??
            0) > 0
      ),
    [guessSong.teamScores]
  );
  const canRevealPodium =
    hasAnyTeamScore ||
    guessSong.currentSongIndex >= guessSong.songs.length - 1;

  const podiumAll5 = useMemo(() => {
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
      for (const m of teamMembers[teamNum]) {
        byId.set(m.playerId, {
          playerId: m.playerId,
          playerName: m.playerName,
          department: m.department || "",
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
      members: mergeMembers(num),
    }))
      .sort((a, b) => b.score - a.score || a.teamNumber - b.teamNumber)
      .map((entry, idx) => ({
        ...entry,
        place: (idx + 1) as 1 | 2 | 3 | 4 | 5,
      }));
  }, [guessSong.songPodium, guessSong.teamScores, teamMembers]);
  const podiumTop3 = podiumAll5.slice(0, 3);
  const podiumRest = podiumAll5.slice(3, 5);

  const hasTeamsReady = guessSong.teamsAssigned || totalAssigned > 0;
  const activeStep: 1 | 2 | 3 = !hasTeamsReady
    ? 1
    : guessSong.status === "BUZZED" ||
        (guessSong.status === "OPEN" && activeSpeaker) ||
        guessSong.status === "REVEALED"
      ? 3
      : 2;

  return (
    <div className="space-y-5">
      {/* Header + Step 1: Equipos 1 al 5 + Inspector & Manual Score Adjustments */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <Music className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-[-0.02em] text-slate-900">
                Adivina la Canción · Equipos 1 al 5
              </h2>
              <p className="text-xs tabular-nums text-slate-500">
                Canción {guessSong.currentSongIndex + 1} de{" "}
                {guessSong.songs.length} ·{" "}
                <span className="font-semibold text-[#022C70]">
                  {guessSong.status === "BUZZED"
                    ? "Turno tomado (respondiendo)"
                    : guessSong.status === "OPEN"
                      ? "Micrófono abierto"
                      : guessSong.status === "REVEALED"
                        ? "Canción revelada"
                        : "En espera"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {guessSong.songPodiumRevealed ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAdminAction({
                    action: "GUESS_SONG_ACTION",
                    subAction: "HIDE_SONG_PODIUM",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#022C70] bg-white px-4 py-2 font-display text-xs font-extrabold text-[#022C70] shadow-soft transition hover:bg-blue-50 disabled:opacity-50"
              >
                ↩ Volver a las Canciones
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || !canRevealPodium}
                onClick={() => {
                  stopAdminAudio();
                  void onAdminAction({
                    action: "GUESS_SONG_ACTION",
                    subAction: "SHOW_SONG_PODIUM",
                  });
                }}
                title={
                  canRevealPodium
                    ? "Proyectar el Podio Final (1°, 2° y 3° lugar) en /proyector y celulares"
                    : "Disponible cuando al menos un equipo sume puntos o al llegar a la canción 12"
                }
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-600 px-4 py-2 font-display text-xs font-extrabold text-white shadow-soft transition hover:brightness-105 disabled:opacity-45"
              >
                <Trophy className="h-4 w-4" />
                🏆 Ver Podio Final (1°, 2° y 3°)
              </button>
            )}

            <button
              type="button"
              disabled={busy || players.length === 0}
              onClick={() => onAdminAction({ action: "ASSIGN_TEAMS" })}
              className="inline-flex items-center gap-2 rounded-xl bg-[#022C70] px-4 py-2 font-display text-xs font-bold text-white shadow-soft transition hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Dices className="h-4 w-4" />
              Asignar Equipos (1 al 5)
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                stopAdminAudio();
                void onAdminAction({
                  action: "GUESS_SONG_ACTION",
                  subAction: "RESET_SCORES",
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar puntos
            </button>
          </div>
        </div>

        <div className="mt-5">
          <GuidedStepBar
            steps={[
              "1. Asignar Equipos",
              "2. Abrir Canción",
              "3. Palabra y Puntos",
            ]}
            activeStep={activeStep}
          />

          {/* 5 Teams Scoreboard + Member Counts (Click to Inspect / Reassign + Quick ±100) */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {TEAM_NUMBERS.map((num) => {
              const theme = TEAM_THEMES[num];
              const membersCount = teamMembers[num].length;
              const score =
                guessSong.teamScores[
                  String(num) as "1" | "2" | "3" | "4" | "5"
                ] ?? 0;
              const isSpeaking =
                (guessSong.status === "BUZZED" || guessSong.status === "OPEN") &&
                activeSpeaker?.teamNumber === num;
              const isWinner =
                guessSong.status === "REVEALED" && guessSong.winnerTeam === num;
              const isBlocked =
                !guessSong.allowSameTeamRetry && blockedTeams.includes(num);
              const isInspected = inspectedTeam === num;

              return (
                <div
                  key={num}
                  className={cn(
                    "relative flex flex-col justify-between rounded-2xl border p-3 transition",
                    isSpeaking || isWinner
                      ? `${theme.border} ${theme.softBg} ring-2 ${theme.ring}`
                      : isInspected
                        ? "border-[#1D4ED8] bg-blue-50/35 ring-2 ring-[#1D4ED8]/15"
                        : "border-slate-200/80 bg-[#F8FAFC]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setInspectedTeam((prev) => (prev === num ? null : num))
                    }
                    title="Clic para ver integrantes y reasignar equipo"
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-lg px-2 py-0.5 font-display text-[11px] font-extrabold text-white",
                          theme.solidBg
                        )}
                      >
                        Equipo {num}
                      </span>
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-500">
                        {membersCount} {membersCount === 1 ? "jug." : "jugs."}
                      </span>
                    </div>
                    <p className="mt-2 font-display text-2xl font-extrabold tabular-nums tracking-[-0.02em] text-slate-900">
                      {score}{" "}
                      <span className="text-[11px] font-semibold text-slate-400">
                        pts
                      </span>
                    </p>
                    {isBlocked && (
                      <span className="mt-1 inline-block rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-[#C8102E]">
                        Bloqueado esta ronda
                      </span>
                    )}
                  </button>

                  {/* Quick Manual ±100 Correction Buttons */}
                  <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-slate-200/70 pt-2">
                    <button
                      type="button"
                      disabled={busy || score <= 0}
                      onClick={() =>
                        onAdminAction({
                          action: "GUESS_SONG_ACTION",
                          subAction: "ADJUST_TEAM_SCORE",
                          teamNumber: num,
                          delta: -100,
                        })
                      }
                      title={`Restar 100 pts al Equipo #${num}`}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1 font-mono text-[10px] font-bold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E] disabled:opacity-35"
                    >
                      -100
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onAdminAction({
                          action: "GUESS_SONG_ACTION",
                          subAction: "ADJUST_TEAM_SCORE",
                          teamNumber: num,
                          delta: 100,
                        })
                      }
                      title={`Sumar 100 pts al Equipo #${num}`}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1 font-mono text-[10px] font-bold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-35"
                    >
                      +100
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Expandable Team Members Inspector + Quick Team Reassignment */}
          {inspectedTeam !== null && (
            <div className="mt-3 rounded-2xl border border-blue-200 bg-blue-50/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-lg px-2.5 py-0.5 font-display text-xs font-extrabold text-white",
                      TEAM_THEMES[inspectedTeam].solidBg
                    )}
                  >
                    Integrantes · Equipo #{inspectedTeam}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    ({teamMembers[inspectedTeam].length} jugadores)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedTeam(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3 w-3" />
                  Cerrar
                </button>
              </div>

              {teamMembers[inspectedTeam].length === 0 ? (
                <p className="mt-2.5 text-xs text-slate-500">
                  Aún no hay jugadores asignados a este equipo.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {teamMembers[inspectedTeam].map((member) => (
                    <div
                      key={member.playerId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {member.playerName}
                        </p>
                        <p className="truncate text-[10px] text-slate-500">
                          {member.department}
                        </p>
                      </div>
                      <select
                        aria-label={`Cambiar equipo de ${member.playerName}`}
                        disabled={busy}
                        value={member.teamNumber ?? inspectedTeam}
                        onChange={(e) =>
                          onAdminAction({
                            action: "REASSIGN_PLAYER_TEAM",
                            playerId: member.playerId,
                            teamNumber: Number(e.target.value) as TeamNumber,
                          })
                        }
                        className="shrink-0 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2 py-1 text-[11px] font-semibold text-slate-700 focus:border-[#1D4ED8] focus:outline-none"
                      >
                        {TEAM_NUMBERS.map((t) => (
                          <option key={t} value={t}>
                            Eq. #{t}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              {unassignedPlayers.length > 0 && (
                <div className="mt-3 border-t border-blue-200/60 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-amber-800">
                    Sin equipo asignado ({unassignedPlayers.length})
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {unassignedPlayers.map((member) => (
                      <div
                        key={member.playerId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2"
                      >
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {member.playerName}
                        </span>
                        <select
                          aria-label={`Asignar equipo a ${member.playerName}`}
                          disabled={busy}
                          defaultValue=""
                          onChange={(e) => {
                            const tn = Number(e.target.value) as TeamNumber;
                            if (tn >= 1 && tn <= 5) {
                              void onAdminAction({
                                action: "REASSIGN_PLAYER_TEAM",
                                playerId: member.playerId,
                                teamNumber: tn,
                              });
                            }
                          }}
                          className="shrink-0 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          <option value="" disabled>
                            Asignar...
                          </option>
                          {TEAM_NUMBERS.map((t) => (
                            <option key={t} value={t}>
                              Eq. #{t}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Complete 1°–5° Team Podium Preview & Speaker Read-Aloud Roster when Active */}
          {guessSong.songPodiumRevealed && (
            <div className="mt-4 rounded-2xl border-2 border-[#D4AF37]/75 bg-gradient-to-b from-amber-50/60 to-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#D97706]" />
                  <h3 className="font-display text-xs font-extrabold uppercase tracking-[0.12em] text-[#022C70]">
                    Podio Final Proyectado en Vivo · Lista Completa de Integrantes
                  </h3>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                  Guardado en pestaña Ganadores
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {podiumTop3.map((entry) => {
                  const theme = TEAM_THEMES[entry.teamNumber];
                  const medal =
                    entry.place === 1
                      ? "🥇 1° Lugar"
                      : entry.place === 2
                        ? "🥈 2° Lugar"
                        : "🥉 3° Lugar";
                  return (
                    <div
                      key={entry.teamNumber}
                      className={cn(
                        "rounded-2xl border-2 p-3",
                        entry.place === 1
                          ? "border-[#D4AF37] bg-amber-50/50"
                          : "border-slate-200 bg-white"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-extrabold text-slate-800">
                          {medal}
                        </span>
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 font-display text-[10px] font-extrabold text-white",
                            theme.solidBg
                          )}
                        >
                          Equipo #{entry.teamNumber}
                        </span>
                      </div>
                      <p className="mt-1.5 font-display text-xl font-black tabular-nums text-slate-900">
                        {entry.score}{" "}
                        <span className="text-xs font-semibold text-slate-400">
                          pts
                        </span>
                        {entry.roundsWon > 0 && (
                          <span className="ml-2 text-[11px] font-medium text-slate-500">
                            · {entry.roundsWon}{" "}
                            {entry.roundsWon === 1 ? "ronda" : "rondas"}
                          </span>
                        )}
                      </p>
                      <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                        Integrantes ({entry.members.length})
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {entry.members.length === 0 ? (
                          <span className="text-[11px] text-slate-400">
                            Sin integrantes
                          </span>
                        ) : (
                          entry.members.map((m) => (
                            <span
                              key={m.playerId}
                              className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                            >
                              {m.playerName}
                              {m.department && m.department !== "General" && (
                                <span className="ml-1 font-normal text-slate-400">
                                  ({m.department})
                                </span>
                              )}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {podiumRest.length > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {podiumRest.map((entry) => {
                    const theme = TEAM_THEMES[entry.teamNumber];
                    return (
                      <div
                        key={entry.teamNumber}
                        className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 font-display text-[10px] font-extrabold text-slate-700">
                              {entry.place}° Lugar
                            </span>
                            <span
                              className={cn(
                                "rounded px-2 py-0.5 font-display text-[10px] font-extrabold text-white",
                                theme.solidBg
                              )}
                            >
                              Equipo #{entry.teamNumber}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              ({entry.members.length})
                            </span>
                          </div>
                          <span className="font-display text-sm font-extrabold tabular-nums text-slate-900">
                            {entry.score} pts
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {entry.members.length === 0 ? (
                            <span className="text-[11px] text-slate-400">
                              Sin integrantes
                            </span>
                          ) : (
                            entry.members.map((m) => (
                              <span
                                key={m.playerId}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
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
            </div>
          )}

          {!hasTeamsReady && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs font-medium text-amber-900">
              Presiona <strong>Asignar Equipos (1 al 5)</strong> para repartir
              aleatoriamente a los {players.length} participantes conectados.
              Quien entre después se asignará automáticamente al equipo con
              menos integrantes.
            </p>
          )}
        </div>
      </section>

      {/* Step 2: Selector de Canción (1 a 12) + Tarjeta Privada del Organizador */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Paso 2 · Selector de Canción (1 a {guessSong.songs.length})
            </h3>
            <p className="text-xs text-slate-500">
              Al cambiar de canción se detiene el audio, se limpia el turno y se
              precarga silenciosamente la nueva pista.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy || guessSong.currentSongIndex <= 0}
              onClick={() => {
                stopAdminAudio();
                void onAdminAction({
                  action: "GUESS_SONG_ACTION",
                  subAction: "SELECT_SONG",
                  songIndex: Math.max(0, guessSong.currentSongIndex - 1),
                });
              }}
              aria-label="Canción anterior"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={
                busy ||
                guessSong.currentSongIndex >= guessSong.songs.length - 1
              }
              onClick={() => {
                stopAdminAudio();
                void onAdminAction({
                  action: "GUESS_SONG_ACTION",
                  subAction: "NEXT_SONG",
                });
              }}
              aria-label="Siguiente canción"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 1..12 Song Number Selector */}
        <div className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-12">
          {guessSong.songs.map((song, idx) => {
            const isSelected = idx === guessSong.currentSongIndex;
            return (
              <button
                key={song.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  stopAdminAudio();
                  void onAdminAction({
                    action: "GUESS_SONG_ACTION",
                    subAction: "SELECT_SONG",
                    songIndex: idx,
                  });
                }}
                title={`Canción #${idx + 1}: ${song.title}`}
                className={cn(
                  "flex h-9 items-center justify-center rounded-xl border font-display text-xs font-bold tabular-nums transition",
                  isSelected
                    ? "border-[#022C70] bg-[#022C70] text-white shadow-sm"
                    : "border-slate-200 bg-[#F8FAFC] text-slate-600 hover:border-slate-300 hover:bg-white"
                )}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Private Organizer Card (Sticker + Secret Answer + Controls) */}
        {currentSong && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                <EyeOff className="h-3 w-3 text-[#C8102E]" />
                Tarjeta privada del organizador · Canción #
                {guessSong.currentSongIndex + 1}
              </span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em]",
                  guessSong.status === "BUZZED"
                    ? "bg-amber-100 text-amber-900"
                    : guessSong.status === "OPEN"
                      ? "bg-emerald-100 text-emerald-800"
                      : guessSong.status === "REVEALED"
                        ? "bg-blue-100 text-[#022C70]"
                        : "bg-slate-200 text-slate-600"
                )}
              >
                {guessSong.status === "BUZZED"
                  ? "Turno tomado · Esperando validación"
                  : guessSong.status === "OPEN"
                    ? "Abierto para pedir palabra"
                    : guessSong.status === "REVEALED"
                      ? "Respuesta revelada"
                      : "Listo para abrir"}
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm">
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
                  variant="admin"
                  alt={`Sticker canción #${guessSong.currentSongIndex + 1}`}
                />
              </div>

              <div className="min-w-0 flex-1 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    Respuesta secreta
                  </p>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                    {currentSong.audioUrl}
                  </span>
                </div>
                <p className="mt-0.5 font-display text-lg font-extrabold tracking-[-0.02em] text-slate-900">
                  {currentSong.title}
                </p>
                <p className="text-xs font-medium text-slate-500">
                  {currentSong.artist}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  stopAdminAudio();
                  void onAdminAction({
                    action: "GUESS_SONG_ACTION",
                    subAction: "OPEN_BUZZ",
                    songIndex: guessSong.currentSongIndex,
                  });
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 font-display text-xs font-bold text-white shadow-soft transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Hand className="h-4 w-4" />
                Abrir Pedir Palabra
              </button>

              <button
                type="button"
                disabled={busy || guessSong.status === "REVEALED"}
                onClick={() => {
                  triggerAdminAudio(currentSong);
                  void onAdminAction({
                    action: "GUESS_SONG_ACTION",
                    subAction: "REVEAL_SONG",
                  });
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#022C70] px-5 py-2.5 font-display text-xs font-bold text-white shadow-soft transition hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                <Eye className="h-4 w-4" />
                Revelar sin ganador
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  triggerAdminAudio(currentSong);
                  void onAdminAction({
                    action: "GUESS_SONG_ACTION",
                    subAction: "PLAY_AUDIO_CUE",
                    songIndex: guessSong.currentSongIndex,
                  });
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 font-display text-xs font-bold transition disabled:opacity-50",
                  playingSongId === currentSong.id
                    ? "border-[#1D4ED8] bg-blue-100 text-[#022C70] ring-2 ring-[#1D4ED8]/20"
                    : "border-blue-200 bg-blue-50 text-[#022C70] hover:bg-blue-100"
                )}
              >
                {playingSongId === currentSong.id ? (
                  <>
                    <AdminAudioEqualizer />
                    <span>Reproduciendo...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4 text-[#1D4ED8]" />
                    <span>Probar / Reproducir Audio</span>
                  </>
                )}
              </button>

              {(playingSongId !== null || Boolean(guessSong.audioCueSongId)) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    stopAdminAudio();
                    void onAdminAction({
                      action: "GUESS_SONG_ACTION",
                      subAction: "STOP_AUDIO_CUE",
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-display text-xs font-bold text-[#C8102E] transition hover:bg-red-100 disabled:opacity-50"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Detener audio
                </button>
              )}

              {guessSong.status === "REVEALED" &&
                guessSong.currentSongIndex < guessSong.songs.length - 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      stopAdminAudio();
                      void onAdminAction({
                        action: "GUESS_SONG_ACTION",
                        subAction: "NEXT_SONG",
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-display text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Siguiente Canción
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
            </div>

            {/* Direct Award Without Buzzer (e.g. if a team sang it live without tapping) */}
            {guessSong.status !== "REVEALED" && (
              <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3">
                <span className="text-[11px] font-semibold text-slate-500">
                  Premiar directo (+100 pts y revelar):
                </span>
                {TEAM_NUMBERS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      triggerAdminAudio(currentSong);
                      void onAdminAction({
                        action: "GUESS_SONG_ACTION",
                        subAction: "REVEAL_AND_AWARD",
                        teamNumber: num,
                        delta: 100,
                      });
                    }}
                    className={cn(
                      "rounded-lg px-2.5 py-1 font-display text-[11px] font-bold text-white shadow-xs transition hover:opacity-90 disabled:opacity-45",
                      TEAM_THEMES[num].solidBg
                    )}
                  >
                    +100 Eq. #{num}
                  </button>
                ))}
              </div>
            )}

            {audioNotice && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
                <span>{audioNotice}</span>
                <button
                  type="button"
                  onClick={() => setAudioNotice(null)}
                  className="shrink-0 font-bold text-amber-700 hover:text-amber-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 3: Atomic Buzzer Turn Control + Bounce-Back ("Falló / Reabrir Palabra") */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Paso 3 · Control de Turno (&ldquo;Pedir la Palabra&rdquo;)
            </h3>
            <p className="text-xs text-slate-500">
              Buzzer atómico anti-colisión: solo el primer equipo en presionar
              obtiene la palabra.
            </p>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-semibold text-slate-700">
            <input
              type="checkbox"
              disabled={busy}
              checked={Boolean(guessSong.allowSameTeamRetry)}
              onChange={(e) =>
                onAdminAction({
                  action: "GUESS_SONG_ACTION",
                  subAction: "TOGGLE_SAME_TEAM_RETRY",
                  allowSameTeamRetry: e.target.checked,
                })
              }
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
            Permitir que el mismo equipo vuelva a intentar
          </label>
        </div>

        {guessSong.status === "REVEALED" && guessSong.winnerTeam ? (
          <div
            className={cn(
              "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4",
              TEAM_THEMES[guessSong.winnerTeam].border,
              TEAM_THEMES[guessSong.winnerTeam].softBg
            )}
          >
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-xl text-white",
                  TEAM_THEMES[guessSong.winnerTeam].solidBg
                )}
              >
                <Trophy className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-sm font-extrabold text-slate-900">
                  ¡+100 pts para el Equipo #{guessSong.winnerTeam}!
                </p>
                <p className="text-xs text-slate-600">
                  Canción revelada en proyector: {currentSong?.title}
                </p>
              </div>
            </div>
          </div>
        ) : activeSpeaker &&
          (guessSong.status === "BUZZED" || guessSong.status === "OPEN") ? (
          <div className="mt-4">
            <div
              className={cn(
                "rounded-2xl border-2 p-5",
                TEAM_THEMES[activeSpeaker.teamNumber].border,
                TEAM_THEMES[activeSpeaker.teamNumber].softBg
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 font-display text-[11px] font-extrabold uppercase tracking-[0.1em] text-white",
                      TEAM_THEMES[activeSpeaker.teamNumber].solidBg
                    )}
                  >
                    <Hand className="h-3.5 w-3.5" />
                    Tiene la palabra · Equipo #{activeSpeaker.teamNumber}
                  </span>
                  <p className="mt-2 font-display text-2xl font-extrabold tracking-[-0.02em] text-slate-900">
                    ✋ ¡{activeSpeaker.playerName} (Equipo #
                    {activeSpeaker.teamNumber}) tiene la palabra!
                  </p>
                  <p className="text-xs font-medium text-slate-600">
                    {activeSpeaker.department}
                  </p>
                  {guessSong.lastWrittenGuess &&
                    guessSong.lastWrittenGuess.teamNumber ===
                      activeSpeaker.teamNumber &&
                    !guessSong.lastWrittenGuess.matched && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                        Escribió:{" "}
                        <strong className="text-slate-900">
                          &ldquo;{guessSong.lastWrittenGuess.text}&rdquo;
                        </strong>
                      </p>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (currentSong) triggerAdminAudio(currentSong);
                      void onAdminAction({
                        action: "GUESS_SONG_ACTION",
                        subAction: "REVEAL_AND_AWARD",
                        teamNumber: activeSpeaker.teamNumber,
                        delta: 100,
                      });
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-display text-xs font-bold text-white shadow-soft transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                    ¡Correcto! (+100 pts Equipo #{activeSpeaker.teamNumber})
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAdminAction({
                        action: "GUESS_SONG_ACTION",
                        subAction: "REJECT_BUZZ_AND_REOPEN",
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-[#C8102E] px-5 py-3 font-display text-xs font-bold text-white shadow-soft transition hover:bg-[#A50D26] disabled:opacity-50"
                  >
                    <X className="h-4 w-4 stroke-[3]" />
                    ❌ Falló / Reabrir Palabra
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-8 text-center">
            <p className="font-display text-sm font-bold text-slate-600">
              {guessSong.status === "OPEN"
                ? "Micrófono abierto · Esperando que un equipo pida la palabra..."
                : "Presiona «Abrir Pedir Palabra» para activar el botón en todos los celulares."}
            </p>
            {blockedTeams.length > 0 && !guessSong.allowSameTeamRetry && (
              <p className="mt-1.5 text-xs font-medium text-slate-500">
                Equipos bloqueados en esta canción:{" "}
                <strong className="text-[#C8102E]">
                  {blockedTeams.map((t) => `Equipo #${t}`).join(", ")}
                </strong>
              </p>
            )}
          </div>
        )}
      </section>

      {/* Accordion: Historial y Auditoría de Rondas (songAuditLog) */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-soft">
        <button
          type="button"
          onClick={() => setAuditOpen((prev) => !prev)}
          aria-expanded={auditOpen}
          className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition hover:bg-slate-50/70"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-[#022C70]">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Historial y Auditoría de Rondas
              </h3>
              <p className="text-xs text-slate-500">
                Bitácora cronológica en DynamoDB y corrección manual de puntos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-slate-600">
              {auditLog.length} {auditLog.length === 1 ? "evento" : "eventos"}
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-slate-400 transition-transform duration-200",
                auditOpen && "rotate-180"
              )}
            />
          </div>
        </button>

        {auditOpen && (
          <div className="border-t border-slate-100 px-6 py-4 space-y-4">
            {/* Compact Manual Points Correction Bar */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                Corrección manual rápida de marcadores
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                {TEAM_NUMBERS.map((num) => {
                  const score =
                    guessSong.teamScores[
                      String(num) as "1" | "2" | "3" | "4" | "5"
                    ] ?? 0;
                  return (
                    <div
                      key={num}
                      className="flex items-center justify-between gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <span className="font-display text-xs font-bold text-slate-800">
                        Eq. #{num}{" "}
                        <span className="font-mono text-[11px] text-slate-400">
                          ({score})
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy || score <= 0}
                          onClick={() =>
                            onAdminAction({
                              action: "GUESS_SONG_ACTION",
                              subAction: "ADJUST_TEAM_SCORE",
                              teamNumber: num,
                              delta: -100,
                            })
                          }
                          className="rounded-md bg-red-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#C8102E] hover:bg-red-100 disabled:opacity-35"
                        >
                          -100
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onAdminAction({
                              action: "GUESS_SONG_ACTION",
                              subAction: "ADJUST_TEAM_SCORE",
                              teamNumber: num,
                              delta: 100,
                            })
                          }
                          className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-35"
                        >
                          +100
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {auditLog.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] py-6 text-center text-xs text-slate-400">
                Aún no hay eventos registrados en esta sesión de Adivina la
                Canción.
              </div>
            ) : (
              <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-2xl border border-slate-200/80">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">
                    <tr className="border-b border-slate-200/80">
                      <th className="px-3 py-2">Hora</th>
                      <th className="px-3 py-2">Canción</th>
                      <th className="px-3 py-2">Acción</th>
                      <th className="px-3 py-2">Jugador / Equipo</th>
                      <th className="px-3 py-2 text-right">Puntos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {auditLog.map((ev) => {
                      const badge = AUDIT_ACTION_META[ev.action];
                      return (
                        <tr key={ev.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-500 tabular-nums">
                            {ev.timestamp}
                          </td>
                          <td className="max-w-[180px] truncate px-3 py-2 font-medium text-slate-800">
                            #{ev.songNumber} · {ev.songTitle}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <span
                              className={cn(
                                "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                badge.className
                              )}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-700">
                            {ev.teamNumber ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className={cn(
                                    "rounded px-1.5 py-0.5 font-display text-[10px] font-bold text-white",
                                    TEAM_THEMES[ev.teamNumber].solidBg
                                  )}
                                >
                                  Eq. #{ev.teamNumber}
                                </span>
                                {ev.playerName && (
                                  <span className="font-semibold text-slate-900">
                                    {ev.playerName}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                {ev.note || "—"}
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-bold tabular-nums">
                            {ev.pointsDelta > 0 ? (
                              <span className="text-emerald-700">
                                +{ev.pointsDelta}
                              </span>
                            ) : ev.pointsDelta < 0 ? (
                              <span className="text-[#C8102E]">
                                {ev.pointsDelta}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

// ============================================================================
// 4. RAFFLE ADMIN (Selector REGALO #1 a #10 + Ruleta en Vivo)
// ============================================================================

function RaffleAdminSection({
  modules,
  players,
  busy,
  onAdminAction,
}: {
  modules: PartyModulesState;
  players: PlayerItem[];
  busy: boolean;
  onAdminAction: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { raffle } = modules;
  const activeGiftNumber = clampRaffleGiftNumber(
    raffle.currentRaffleGiftNumber
  );
  const activeGiftLabel = formatRaffleGiftLabel(activeGiftNumber);
  const assignedGiftWinner = raffle.raffleWinners?.[activeGiftNumber] ?? null;
  const assignedCount = RAFFLE_GIFT_NUMBERS.filter((n) =>
    Boolean(raffle.raffleWinners?.[n])
  ).length;
  const nextAvailableGift =
    RAFFLE_GIFT_NUMBERS.find((n) => !raffle.raffleWinners?.[n]) ?? null;

  const [prizeName, setPrizeName] = useState(
    raffle.prizeName || activeGiftLabel
  );
  const [excludePrevious, setExcludePrevious] = useState(
    raffle.excludePreviousWinners
  );
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const autoRevealTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPrizeName(raffle.prizeName || formatRaffleGiftLabel(activeGiftNumber));
  }, [raffle.prizeName, activeGiftNumber]);

  useEffect(() => {
    return () => {
      if (autoRevealTimerRef.current) {
        window.clearTimeout(autoRevealTimerRef.current);
      }
    };
  }, []);

  const handleSelectGift = async (giftNum: number) => {
    const label = formatRaffleGiftLabel(giftNum);
    setPrizeName(label);
    await onAdminAction({
      action: "RAFFLE_ACTION",
      subAction: "SELECT_GIFT",
      giftNumber: giftNum,
      prizeName: label,
    });
  };

  const handleSpinRaffle = async () => {
    await onAdminAction({
      action: "RAFFLE_ACTION",
      subAction: "SPIN_RAFFLE",
      giftNumber: activeGiftNumber,
      prizeName: prizeName.trim() || activeGiftLabel,
      excludePreviousWinners: excludePrevious,
    });

    if (autoRevealTimerRef.current) {
      window.clearTimeout(autoRevealTimerRef.current);
    }
    // Automatically reveal & archive winner in EVENT#TRITECH_LOTERIA once the 3.8s carousel settles
    autoRevealTimerRef.current = window.setTimeout(() => {
      onAdminAction({
        action: "RAFFLE_ACTION",
        subAction: "REVEAL_RAFFLE_WINNER",
      }).catch(() => {});
    }, 3900);
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-[#C8102E]">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold tracking-[-0.02em] text-slate-900">
              Rifa / Ruleta · Regalos #1 al #10
            </h2>
            <p className="text-xs tabular-nums text-slate-500">
              {players.length} conectados · {assignedCount}/10 regalos sorteados
              · Excluye automáticamente ganadores de regalos anteriores.
            </p>
          </div>
        </div>

        {assignedCount > 0 &&
          (confirmClearAll ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-red-900">
                ¿Limpiar los 10 regalos?
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onAdminAction({
                    action: "RAFFLE_ACTION",
                    subAction: "CLEAR_RAFFLE_GIFTS",
                  });
                  setConfirmClearAll(false);
                }}
                className="rounded-lg bg-[#C8102E] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
              >
                Sí
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmClearAll(false)}
                className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-slate-600"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy || raffle.status === "SPINNING"}
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar 10 regalos
            </button>
          ))}
      </div>

      <div className="mt-5 space-y-5">
        <GuidedStepBar
          steps={[
            "1. Elegir Regalo (#1–#10)",
            "2. Girar en Vivo",
            "3. Anunciar Ganador",
          ]}
          activeStep={
            raffle.status === "IDLE"
              ? 1
              : raffle.status === "SPINNING"
                ? 2
                : 3
          }
        />

        {/* 2x5 Gift Selector Grid (#1 to #10) */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-[0.1em] text-slate-500">
              Selecciona el regalo a sortear
            </label>
            <span className="rounded-full bg-[#C8102E]/10 px-2.5 py-0.5 font-display text-xs font-extrabold text-[#C8102E]">
              Activo: {activeGiftLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {RAFFLE_GIFT_NUMBERS.map((num) => {
              const isSelected = num === activeGiftNumber;
              const winner = raffle.raffleWinners?.[num];
              return (
                <button
                  key={num}
                  type="button"
                  disabled={busy || raffle.status === "SPINNING"}
                  onClick={() => handleSelectGift(num)}
                  className={cn(
                    "group relative flex flex-col items-start rounded-2xl border-2 px-3 py-2.5 text-left transition disabled:opacity-50",
                    isSelected
                      ? "border-[#C8102E] bg-red-50/70 ring-2 ring-[#C8102E]/20"
                      : winner
                        ? "border-emerald-200 bg-emerald-50/50 hover:border-emerald-300"
                        : "border-slate-200 bg-[#F8FAFC] hover:border-slate-300 hover:bg-white"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={cn(
                        "font-display text-xs font-extrabold tracking-[-0.01em]",
                        isSelected
                          ? "text-[#C8102E]"
                          : winner
                            ? "text-emerald-800"
                            : "text-slate-900"
                      )}
                    >
                      REGALO #{num}
                    </span>
                    {winner && (
                      <span
                        title={`Ganado por ${winner.playerName}`}
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <p
                    className={cn(
                      "mt-1 w-full truncate text-[11px]",
                      winner
                        ? "font-semibold text-emerald-900"
                        : "text-slate-400"
                    )}
                  >
                    {winner ? winner.playerName : "Sin sortear"}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Helpful notice when re-selecting an already-drawn gift */}
        {assignedGiftWinner && raffle.status === "IDLE" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            <span>
              <strong>{activeGiftLabel}</strong> ya fue asignado a{" "}
              <strong>{assignedGiftWinner.playerName}</strong>. Si no está
              presente en el salón, presiona <strong>Girar Ruleta</strong> para
              volver a sortear este mismo número.
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Descripción opcional del premio (se muestra bajo {activeGiftLabel})
          </label>
          <input
            type="text"
            value={prizeName}
            onChange={(e) => setPrizeName(e.target.value)}
            placeholder={`Ej. ${activeGiftLabel} · Canasta Navideña`}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5">
          <input
            type="checkbox"
            checked={excludePrevious}
            onChange={(e) => setExcludePrevious(e.target.checked)}
            className="h-4 w-4 accent-[#022C70]"
          />
          <div className="text-xs">
            <p className="font-semibold text-slate-900">
              Excluir también ganadores previos de Lotería
            </p>
            <p className="text-slate-500">
              Los ganadores de Regalos #1–#10 siempre quedan excluidos
              automáticamente de los siguientes sorteos.
            </p>
          </div>
        </label>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={busy || raffle.status === "SPINNING" || players.length === 0}
            onClick={handleSpinRaffle}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C8102E] px-6 py-3 font-display text-sm font-bold text-white shadow-soft transition hover:bg-[#A50D26] disabled:opacity-50"
          >
            {raffle.status === "SPINNING" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Girando ruleta · {activeGiftLabel}...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {assignedGiftWinner
                  ? `Volver a sortear · ${activeGiftLabel}`
                  : `Girar Ruleta · ${activeGiftLabel}`}
              </>
            )}
          </button>

          {raffle.status === "SPINNING" && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onAdminAction({
                  action: "RAFFLE_ACTION",
                  subAction: "REVEAL_RAFFLE_WINNER",
                })
              }
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Revelar ahora
            </button>
          )}

          {raffle.status !== "IDLE" && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onAdminAction({
                  action: "RAFFLE_ACTION",
                  subAction: "RESET_RAFFLE",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#022C70] px-4 py-3 font-display text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <ChevronRight className="h-4 w-4" />
              {nextAvailableGift
                ? `Siguiente (${formatRaffleGiftLabel(nextAvailableGift)})`
                : "Listo para otro premio"}
            </button>
          )}
        </div>

        {raffle.status === "WINNER" && raffle.selectedWinner && (
          <div className="mt-4 rounded-2xl border-2 border-[#D4AF37]/75 bg-amber-50/55 p-5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#C8102E]">
              <Trophy className="h-4 w-4" />
              Ganador del {activeGiftLabel} · Registrado en Historial
            </div>
            <p className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.02em] text-slate-900">
              {raffle.selectedWinner.playerName}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {raffle.selectedWinner.department} · Premio:{" "}
              <strong>{raffle.prizeName || activeGiftLabel}</strong>
            </p>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1 text-xs text-slate-400">
          <Users className="h-3.5 w-3.5" />
          <span>
            Todos los jugadores conectados ven automáticamente su boleto digital
            en su celular.
          </span>
        </div>
      </div>
    </section>
  );
}
