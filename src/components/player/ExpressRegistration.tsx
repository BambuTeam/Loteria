"use client";

import { useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { AlertCircle, Info, Loader2 } from "lucide-react";
import { ConnectionBadge, type PollingStatus } from "@/components/ConnectionBadge";
import type {
  BrandAssets,
  StorageBackendMode,
  WinMode,
} from "@/types/game";

interface ExpressRegistrationProps {
  brand: BrandAssets;
  winMode: WinMode;
  roundNumber: number;
  playerName: string;
  department: string;
  onPlayerNameChange: (value: string) => void;
  onDepartmentChange: (value: string) => void;
  onSubmit: (name: string, department: string) => Promise<boolean>;
  isSubmitting: boolean;
  joinError: string | null;
  notice?: string | null;
  connectionStatus: PollingStatus;
  storageMode: StorageBackendMode;
}

const QUICK_DEPARTMENTS = [
  "Ventas",
  "Operaciones",
  "Logística",
  "Planta",
  "Ingeniería",
  "Administración",
];

export function ExpressRegistration({
  brand,
  winMode,
  roundNumber,
  playerName,
  department,
  onPlayerNameChange,
  onDepartmentChange,
  onSubmit,
  isSubmitting,
  joinError,
  notice,
  connectionStatus,
  storageMode,
}: ExpressRegistrationProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (isSubmitting) return;

    const cleanName = playerName.trim();
    const cleanDept = department.trim();

    if (!cleanName) {
      setLocalError("Ingresa tu nombre completo para continuar.");
      return;
    }

    setLocalError(null);
    await onSubmit(cleanName, cleanDept);
  };

  const visibleError = localError || joinError;
  const modeLabel =
    winMode === "THREE_IN_A_ROW" ? "Modo: 3 en línea" : "Modo: Cartón lleno";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-white shadow-card"
        >
          <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

          {/* Hanging Christmas Ornaments — subtle pendulum sway */}
          <motion.div
            aria-hidden="true"
            animate={{ rotate: [-1.5, 1.5, -1.5] }}
            transition={{
              duration: 6,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{ transformOrigin: "top center" }}
            className="pointer-events-none absolute top-0 right-3 z-10 select-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand.christmasOrnaments}
              alt=""
              draggable={false}
              className="h-20 w-auto object-contain sm:h-24"
            />
          </motion.div>

          <div className="relative p-6 sm:p-8">
            <div className="flex items-center gap-3 pr-20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brand.officialLogo}
                alt="Grupo Tritech"
                className="h-8 w-auto object-contain"
              />
              <div className="h-6 w-px bg-slate-200" />
              <Image
                src={brand.anniversarySeal}
                alt="50+ años"
                width={34}
                height={34}
                className="h-8 w-8 object-contain"
              />
              <span className="rounded-md border border-red-200/80 bg-red-50/70 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#C8102E]">
                FUCHS
              </span>
            </div>

            {/* Official "Convivio Navideño" typographic graphic */}
            <div className="mt-4 pr-14">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brand.christmasTitle}
                alt="Convivio Navideño"
                draggable={false}
                className="h-11 w-auto max-w-[235px] object-contain object-left sm:h-12 sm:max-w-[260px]"
              />
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span>Ronda {roundNumber}</span>
                  <span>·</span>
                  <span className="font-semibold text-[#022C70]">{modeLabel}</span>
                </div>
                <ConnectionBadge
                  status={connectionStatus}
                  storageMode={storageMode}
                  compact
                />
              </div>

              <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Lotería Grupo Tritech · FUCHS
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Ingresa tus datos para recibir tu cartón 3×3.
              </p>
            </div>

          {notice && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-900"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="player-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Nombre completo
              </label>
              <input
                id="player-name"
                name="playerName"
                type="text"
                required
                autoComplete="name"
                autoCapitalize="words"
                enterKeyHint="next"
                value={playerName}
                onChange={(e) => {
                  onPlayerNameChange(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Ej. Carlos Mendoza"
                disabled={isSubmitting}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-400 transition focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="player-department"
                className="block text-xs font-semibold text-slate-700"
              >
                Departamento{" "}
                <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <input
                id="player-department"
                name="department"
                type="text"
                autoCapitalize="words"
                enterKeyHint="done"
                value={department}
                onChange={(e) => onDepartmentChange(e.target.value)}
                placeholder="Ej. Ventas Industriales"
                disabled={isSubmitting}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-400 transition focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {QUICK_DEPARTMENTS.map((dept) => {
                  const selected =
                    department.trim().toLowerCase() === dept.toLowerCase();
                  return (
                    <button
                      key={dept}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => onDepartmentChange(dept)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        selected
                          ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                          : "border-slate-200 bg-[#F8FAFC] text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      {dept}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#022C70] px-6 py-3.5 text-base font-semibold text-white transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generando cartón único...
                </>
              ) : (
                "Generar mi Cartón 3×3"
              )}
            </button>

            {visibleError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#D9232E]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{visibleError}</span>
              </div>
            )}
          </form>
        </div>
      </motion.div>
    </main>
  );
}
