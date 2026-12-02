"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, RotateCcw, Shuffle, Users, X } from "lucide-react";

export type ResetRoundMode = "shuffle" | "round" | "full";

interface ResetGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmReset: (mode: ResetRoundMode) => Promise<void>;
  playerCount: number;
  drawnCount: number;
  deckSize: number;
}

export function ResetGameModal({
  isOpen,
  onClose,
  onConfirmReset,
  playerCount,
  drawnCount,
  deckSize,
}: ResetGameModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [mode, setMode] = useState<ResetRoundMode>("shuffle");
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setMode("shuffle");
      setIsResetting(false);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    setIsResetting(true);
    try {
      await onConfirmReset(mode);
      onClose();
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-[#D9232E]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#D9232E]">
                    Confirmación {step} de 2
                  </p>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    Reiniciar Ronda
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {step === 1 ? (
              <div className="mt-5 space-y-3">
                <p className="text-sm text-slate-600">
                  Estado actual: <strong>{drawnCount} cartas cantadas</strong> y{" "}
                  <strong>{playerCount} jugadores</strong> conectados. Elige el tipo de
                  reinicio:
                </p>

                <button
                  type="button"
                  onClick={() => setMode("shuffle")}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    mode === "shuffle"
                      ? "border-[#1D4ED8] bg-blue-50/60 ring-1 ring-[#1D4ED8]"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Shuffle className="h-4 w-4 text-[#1D4ED8]" />
                    <span className="font-display text-sm font-bold text-slate-900">
                      Nueva Ronda · Barajear Cartones Nuevos (Recomendado)
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Mantiene conectados a los <strong>{playerCount} jugadores</strong>,
                    reparte automáticamente un <strong>cartón 3×3 único y nuevo</strong> a
                    cada uno (sin repetir en ninguna ronda) y activa animación de barajeo en
                    sus celulares.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("round")}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    mode === "round"
                      ? "border-[#022C70] bg-slate-50 ring-1 ring-[#022C70]"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <RotateCcw className="h-4 w-4 text-[#022C70]" />
                    <span className="font-display text-sm font-bold text-slate-900">
                      Reinicio Rápido (Conservar Mismos Cartones)
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Baraja de nuevo las {deckSize} figuras y borra todas las marcas en
                    celulares manteniendo el mismo cartón actual de cada jugador.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("full")}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    mode === "full"
                      ? "border-[#D9232E] bg-red-50/50 ring-1 ring-[#D9232E]"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="h-4 w-4 text-[#D9232E]" />
                    <span className="font-display text-sm font-bold text-slate-900">
                      Desconectar a Todos y Empezar desde Cero
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Limpia las {deckSize} cartas y desconecta a todos los jugadores para
                    que vuelvan a escanear el QR e ingresar sus datos.
                  </p>
                </button>

                <div className="mt-6 flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-xl bg-[#022C70] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    Continuar →
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5">
                <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-900">
                  <p className="font-bold">¿Estás 100% seguro?</p>
                  <p className="mt-1 text-xs leading-relaxed text-red-800">
                    {mode === "shuffle"
                      ? "Se avanzará a la siguiente ronda conservando a todos los jugadores conectados y generando automáticamente un cartón 3×3 único y nuevo para cada uno (con unicidad global)."
                      : mode === "full"
                        ? "Se limpiarán las cartas cantadas, ganadores y se desconectarán todos los jugadores actuales para que vuelvan a registrarse."
                        : "Se borrarán las cartas cantadas, ganadores y las fichas marcadas por todos los jugadores manteniendo sus cartones asignados."}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    disabled={isResetting}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    ← Volver
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    disabled={isResetting}
                    className="rounded-xl bg-[#D9232E] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#B91C1C] disabled:opacity-60"
                  >
                    {isResetting ? "Reiniciando..." : "Sí, reiniciar ronda"}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
