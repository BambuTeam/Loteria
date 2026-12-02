"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Loader2, RotateCcw, X } from "lucide-react";

interface HardResetEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmHardReset: (clearHistoricalWinners: boolean) => Promise<void>;
  playerCount: number;
  historicalWinnersCount: number;
}

export function HardResetEventModal({
  isOpen,
  onClose,
  onConfirmHardReset,
  playerCount,
  historicalWinnersCount,
}: HardResetEventModalProps) {
  const [clearHistory, setClearHistory] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setClearHistory(false);
      setIsResetting(false);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    if (isResetting) return;
    setIsResetting(true);
    try {
      await onConfirmHardReset(clearHistory);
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
            className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-[#C8102E]">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C8102E]">
                      Preparación previa al evento
                    </p>
                    <h3 className="text-lg font-bold text-slate-900">
                      Restablecer Evento (Ronda 1)
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isResetting}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs leading-relaxed text-slate-600">
                <p>Al confirmar se ejecutará una limpieza completa:</p>
                <ul className="list-disc space-y-1 pl-4 text-slate-700">
                  <li>
                    Fija el contador en <strong>Ronda 1</strong> y restaura las{" "}
                    <strong>24 cartas</strong>.
                  </li>
                  <li>
                    Desconecta a los <strong>{playerCount}</strong> jugadores de
                    prueba y libera todas las firmas, líneas y bloqueos de
                    dispositivo.
                  </li>
                  <li>
                    Vuelve a habilitar el código QR visible en el proyector para
                    recibir a los asistentes del evento.
                  </li>
                </ul>
              </div>

              {/* Optional Checkbox to also wipe EVENT#TRITECH_LOTERIA historical winners */}
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300">
                <input
                  type="checkbox"
                  checked={clearHistory}
                  onChange={(e) => setClearHistory(e.target.checked)}
                  disabled={isResetting}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#C8102E]"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">
                    Borrar también el historial de ganadores anteriores
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    Limpia{" "}
                    <span className="font-mono text-[11px]">
                      EVENT#TRITECH_LOTERIA
                    </span>{" "}
                    ({historicalWinnersCount}{" "}
                    {historicalWinnersCount === 1 ? "registro" : "registros"}{" "}
                    actuales) para dejar el contador en 0.
                  </p>
                </div>
              </label>

              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isResetting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={isResetting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C8102E] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#A50D26] disabled:opacity-60"
                >
                  {isResetting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Restableciendo...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Sí, restablecer a Ronda 1
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
