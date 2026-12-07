"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  Eye,
  Gift,
  HelpCircle,
  Loader2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  ActiveModule,
  PartyModulesState,
  PlayerItem,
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
  if (activeModule === "BUZZER") {
    return (
      <BuzzerAdminSection
        modules={modules}
        busy={busy}
        onAdminAction={onAdminAction}
      />
    );
  }
  if (activeModule === "POLL") {
    return (
      <PollAdminSection
        modules={modules}
        playersCount={players.length}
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

  const [durationSec, setDurationSec] = useState(trivia.durationSec || 20);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQuestion, setNewQuestion] = useState("");
  const [newCategory, setNewCategory] = useState("Convivio Navideño");
  const [newOptions, setNewOptions] = useState<[string, string, string, string]>([
    "",
    "",
    "",
    "",
  ]);
  const [newCorrectIndex, setNewCorrectIndex] = useState(0);

  const topScores = useMemo(
    () =>
      Object.values(trivia.scores)
        .sort((a, b) => b.points - a.points)
        .slice(0, 8),
    [trivia.scores]
  );

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || newOptions.some((o) => !o.trim())) return;
    await onAdminAction({
      action: "TRIVIA_ACTION",
      subAction: "ADD_QUESTION",
      question: {
        question: newQuestion.trim(),
        category: newCategory.trim() || "General",
        options: newOptions.map((o) => o.trim()) as [
          string,
          string,
          string,
          string,
        ],
        correctIndex: newCorrectIndex,
      },
    });
    setNewQuestion("");
    setNewOptions(["", "", "", ""]);
    setNewCorrectIndex(0);
    setShowAddForm(false);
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
                {trivia.questions.length} · Estado:{" "}
                <span className="font-semibold text-[#022C70]">
                  {trivia.status}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-slate-600">
              <span>Segundos:</span>
              <input
                type="number"
                min={5}
                max={90}
                value={durationSec}
                onChange={(e) =>
                  setDurationSec(Math.max(5, Math.min(90, Number(e.target.value) || 20)))
                }
                className="w-12 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-center font-mono text-xs font-bold tabular-nums text-slate-900"
              />
            </label>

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
              steps={["1. Preparar", "2. Lanzar en Vivo", "3. Revelar Resultado"]}
              activeStep={
                trivia.status === "IDLE"
                  ? 1
                  : trivia.status === "QUESTION"
                    ? 2
                    : 3
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-600">
                {currentQ.category || "General"}
              </span>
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
                            : "bg-white border border-slate-200 text-slate-600"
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

            {/* Stage Flow Buttons */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAdminAction({
                    action: "TRIVIA_ACTION",
                    subAction: "START_QUESTION",
                    questionIndex: trivia.currentQuestionIndex,
                    durationSec,
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 font-display text-xs font-bold text-white transition hover:bg-[#022C70] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Iniciar Pregunta
              </button>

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

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAdminAction({
                    action: "TRIVIA_ACTION",
                    subAction: "NEXT_QUESTION",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-display text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
              >
                Siguiente Pregunta
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Top Scores Snapshot */}
      {topScores.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Tabla de Posiciones Actual
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {topScores.map((s, idx) => (
              <div
                key={s.playerId}
                className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#022C70] font-display text-xs font-bold tabular-nums text-white">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {s.playerName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {s.department} · {s.correctCount} aciertos
                    </p>
                  </div>
                </div>
                <span className="font-display text-sm font-bold tabular-nums text-[#1D4ED8]">
                  {s.points} pts
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Question Bank + Quick Add Form */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Banco de Preguntas ({trivia.questions.length})
            </h3>
            <p className="text-xs text-slate-500">
              Haz clic en cualquier pregunta para seleccionarla o agrega una nueva.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#022C70] px-3.5 py-2 font-display text-xs font-bold text-white hover:bg-[#1D4ED8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva pregunta
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddQuestion}
            className="mt-4 space-y-3 rounded-2xl border border-blue-200 bg-blue-50/35 p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                placeholder="Escribe la pregunta..."
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none sm:col-span-2"
              />
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Categoría (opcional)"
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {newOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCorrectIndex(idx)}
                    title="Marcar como respuesta correcta"
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-display text-xs font-bold transition",
                      newCorrectIndex === idx
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                    )}
                  >
                    {newCorrectIndex === idx ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      OPTION_LETTERS[idx]
                    )}
                  </button>
                  <input
                    type="text"
                    required
                    value={opt}
                    onChange={(e) => {
                      const next = [...newOptions] as [
                        string,
                        string,
                        string,
                        string,
                      ];
                      next[idx] = e.target.value;
                      setNewOptions(next);
                    }}
                    placeholder={`Opción ${OPTION_LETTERS[idx]}`}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] font-medium text-slate-500">
                Respuesta correcta seleccionada:{" "}
                <strong className="text-emerald-700">
                  Opción {OPTION_LETTERS[newCorrectIndex]}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#022C70] px-4 py-1.5 font-display text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  Guardar pregunta
                </button>
              </div>
            </div>
          </form>
        )}

        <ul className="mt-4 divide-y divide-slate-100">
          {trivia.questions.map((q, idx) => {
            const isActive = idx === trivia.currentQuestionIndex;
            return (
              <li
                key={q.id}
                className={cn(
                  "flex items-center justify-between gap-3 py-2.5",
                  isActive && "bg-blue-50/40 -mx-3 px-3 rounded-xl"
                )}
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onAdminAction({
                      action: "TRIVIA_ACTION",
                      subAction: "START_QUESTION",
                      questionIndex: idx,
                      durationSec,
                    })
                  }
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums",
                      isActive
                        ? "bg-[#1D4ED8] text-white"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {q.question}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {q.category || "General"} · Correcta:{" "}
                      {OPTION_LETTERS[q.correctIndex]} ({q.options[q.correctIndex]})
                    </p>
                  </div>
                </button>

                {trivia.questions.length > 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAdminAction({
                        action: "TRIVIA_ACTION",
                        subAction: "DELETE_QUESTION",
                        questionId: q.id,
                      })
                    }
                    title="Eliminar pregunta"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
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
// 2. BUZZER ADMIN
// ============================================================================

function BuzzerAdminSection({
  modules,
  busy,
  onAdminAction,
}: {
  modules: PartyModulesState;
  busy: boolean;
  onAdminAction: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { buzzer } = modules;
  const [promptDraft, setPromptDraft] = useState(buzzer.promptText);

  useEffect(() => {
    setPromptDraft(buzzer.promptText);
  }, [buzzer.promptText]);

  const firstWinner = buzzer.buzzes[0] ?? null;
  const scoresList = useMemo(
    () =>
      Object.values(buzzer.scores).sort((a, b) => b.points - a.points),
    [buzzer.scores]
  );

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#C8102E]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-[-0.02em] text-slate-900">
                Control de Timbre (Buzzer)
              </h2>
              <p className="text-xs text-slate-500">
                Estado actual:{" "}
                <strong
                  className={cn(
                    buzzer.status === "OPEN"
                      ? "text-emerald-700"
                      : buzzer.status === "WINNER"
                        ? "text-[#C8102E]"
                        : "text-slate-700"
                  )}
                >
                  {buzzer.status === "OPEN"
                    ? "TIMBRE ABIERTO"
                    : buzzer.status === "WINNER"
                      ? "GANADOR DETECTADO"
                      : "BLOQUEADO"}
                </strong>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <GuidedStepBar
            steps={["1. Preparar", "2. Abrir Timbre", "3. Revelar y Puntuar"]}
            activeStep={
              buzzer.status === "LOCKED"
                ? 1
                : buzzer.status === "OPEN"
                  ? 2
                  : 3
            }
          />
          <label className="block text-xs font-semibold text-slate-700">
            Consigna o pregunta en pantalla (opcional)
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              type="text"
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              placeholder="Ej. Nombra 3 productos o líneas de negocio..."
              className="flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onAdminAction({
                  action: "BUZZER_ACTION",
                  subAction: "SET_PROMPT",
                  promptText: promptDraft,
                })
              }
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Guardar texto
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onAdminAction({
                action: "BUZZER_ACTION",
                subAction: "OPEN_BUZZER",
                promptText: promptDraft,
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-display text-sm font-bold text-white shadow-soft transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <Unlock className="h-4 w-4" />
            Abrir Timbre
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onAdminAction({
                action: "BUZZER_ACTION",
                subAction: "RESET_BUZZER",
              })
            }
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 font-display text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            Bloquear / Reiniciar Timbre
          </button>
        </div>

        {/* First Winner + Reaction Times + Points Award */}
        {firstWinner && (
          <div className="mt-6 rounded-2xl border border-[#D4AF37]/60 bg-amber-50/40 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C8102E]">
                  ¡Primero en presionar! (+0.000s)
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold tracking-[-0.02em] text-slate-900">
                  {firstWinner.playerName}
                </p>
                <p className="text-xs text-slate-500">
                  {firstWinner.department}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onAdminAction({
                      action: "BUZZER_ACTION",
                      subAction: "AWARD_POINTS",
                      playerId: firstWinner.playerId,
                      playerName: firstWinner.playerName,
                      department: firstWinner.department,
                      delta: 100,
                    })
                  }
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-display text-xs font-bold tabular-nums text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  +100 pts
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onAdminAction({
                      action: "BUZZER_ACTION",
                      subAction: "AWARD_POINTS",
                      playerId: firstWinner.playerId,
                      playerName: firstWinner.playerName,
                      department: firstWinner.department,
                      delta: -50,
                    })
                  }
                  className="rounded-xl bg-[#C8102E] px-4 py-2 font-display text-xs font-bold tabular-nums text-white transition hover:bg-[#A50D26] disabled:opacity-50"
                >
                  -50 pts
                </button>
              </div>
            </div>

            {buzzer.buzzes.length > 1 && (
              <div className="mt-4 border-t border-amber-200/70 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                  Orden de llegada
                </p>
                <div className="space-y-1.5">
                  {buzzer.buzzes.slice(0, 6).map((b, idx) => (
                    <div
                      key={b.playerId}
                      className="flex items-center justify-between rounded-lg bg-white/80 px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-slate-800">
                        #{idx + 1} {b.playerName}{" "}
                        <span className="font-normal text-slate-500">
                          ({b.department})
                        </span>
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#022C70]">
                        +{(b.deltaMs / 1000).toFixed(3)}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {scoresList.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Marcador del Timbre
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {scoresList.map((s) => (
              <div
                key={s.playerId}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {s.playerName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {s.department}
                  </p>
                </div>
                <span className="font-display text-sm font-bold tabular-nums text-[#022C70]">
                  {s.points} pts
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ============================================================================
// 3. POLL ADMIN
// ============================================================================

function PollAdminSection({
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
  const { poll } = modules;
  const [question, setQuestion] = useState(poll.question);
  const [usePlayers, setUsePlayers] = useState(
    poll.allowConnectedPlayersAsOptions
  );
  const [optionsText, setOptionsText] = useState(
    poll.allowConnectedPlayersAsOptions
      ? "Administración\nOperaciones\nVentas\nIT\nSYSO\nRRHH"
      : poll.options.join("\n")
  );

  const totalVotes = useMemo(
    () => Object.values(poll.votes).reduce((acc, v) => acc + v, 0),
    [poll.votes]
  );

  const handleLaunchPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedOptions = optionsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    await onAdminAction({
      action: "POLL_ACTION",
      subAction: "START_POLL",
      question,
      options: parsedOptions,
      allowConnectedPlayersAsOptions: usePlayers,
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-[-0.02em] text-slate-900">
                Votación / Encuesta en Vivo
              </h2>
              <p className="text-xs tabular-nums text-slate-500">
                Estado:{" "}
                <strong
                  className={
                    poll.status === "OPEN" ? "text-emerald-700" : "text-slate-600"
                  }
                >
                  {poll.status === "OPEN" ? "ABIERTA" : "CERRADA"}
                </strong>{" "}
                · {totalVotes} votos recibidos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {poll.status === "OPEN" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAdminAction({
                    action: "POLL_ACTION",
                    subAction: "CLOSE_POLL",
                  })
                }
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cerrar votación
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAdminAction({
                    action: "POLL_ACTION",
                    subAction: "REOPEN_POLL",
                  })
                }
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Reabrir votación actual
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleLaunchPoll} className="mt-5 space-y-4">
          <GuidedStepBar
            steps={["1. Preparar", "2. Lanzar en Vivo", "3. Cerrar y Ver"]}
            activeStep={
              poll.status === "OPEN"
                ? 2
                : totalVotes > 0
                  ? 3
                  : 1
            }
          />
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Pregunta de la encuesta
            </label>
            <input
              type="text"
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ej. ¿Quién del equipo siempre trae el mejor ambiente?"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5">
            <input
              type="checkbox"
              checked={usePlayers}
              onChange={(e) => setUsePlayers(e.target.checked)}
              className="h-4 w-4 accent-[#022C70]"
            />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">
                Usar jugadores conectados como opciones ({playersCount} activos)
              </p>
              <p className="text-slate-500">
                Ideal para dinámicas &ldquo;¿Quién del equipo...?&rdquo; en vivo.
              </p>
            </div>
          </label>

          {!usePlayers && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Opciones (una por línea)
              </label>
              <textarea
                rows={4}
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                placeholder={"Opción 1\nOpción 2\nOpción 3"}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-[#022C70] px-5 py-2.5 font-display text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Lanzar Nueva Votación
          </button>
        </form>

        {/* Live Results Preview */}
        {poll.options.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Resultados en vivo ({totalVotes} votos)
            </p>
            <div className="space-y-2.5">
              {poll.options.map((opt, idx) => {
                const count = poll.votes[String(idx)] ?? 0;
                const pct =
                  totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="truncate text-slate-800">{opt}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ============================================================================
// 4. RAFFLE ADMIN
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
  const [prizeName, setPrizeName] = useState(raffle.prizeName);
  const [excludePrevious, setExcludePrevious] = useState(
    raffle.excludePreviousWinners
  );
  const autoRevealTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (autoRevealTimerRef.current) {
        window.clearTimeout(autoRevealTimerRef.current);
      }
    };
  }, []);

  const handleSpinRaffle = async () => {
    await onAdminAction({
      action: "RAFFLE_ACTION",
      subAction: "SPIN_RAFFLE",
      prizeName,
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
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-[#022C70]">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold tracking-[-0.02em] text-slate-900">
              Rifa / Ruleta entre Conectados
            </h2>
            <p className="text-xs tabular-nums text-slate-500">
              {players.length} participantes conectados · El ganador se guarda
              automáticamente en el Historial de Ganadores.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <GuidedStepBar
          steps={["1. Preparar Premio", "2. Girar en Vivo", "3. Revelar Ganador"]}
          activeStep={
            raffle.status === "IDLE"
              ? 1
              : raffle.status === "SPINNING"
                ? 2
                : 3
          }
        />
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Nombre del premio a sortear
          </label>
          <input
            type="text"
            value={prizeName}
            onChange={(e) => setPrizeName(e.target.value)}
            placeholder="Ej. Smart TV 55 pulgadas · Canasta Navideña"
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
              Excluir ganadores previos
            </p>
            <p className="text-slate-500">
              Evita repetir a quienes ya ganaron en Lotería o en sorteos
              anteriores.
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
                Girando ruleta en proyector...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Girar Ruleta entre Conectados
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Listo para otro premio
            </button>
          )}
        </div>

        {raffle.status === "WINNER" && raffle.selectedWinner && (
          <div className="mt-5 rounded-2xl border border-[#D4AF37]/70 bg-amber-50/50 p-5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#C8102E]">
              <Trophy className="h-4 w-4" />
              Ganador registrado en Historial de Premios
            </div>
            <p className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.02em] text-slate-900">
              {raffle.selectedWinner.playerName}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {raffle.selectedWinner.department} · Premio:{" "}
              <strong>{raffle.prizeName}</strong>
            </p>
          </div>
        )}

        <div className="flex items-center gap-2 pt-2 text-xs text-slate-400">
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
