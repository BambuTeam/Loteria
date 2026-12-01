"use client";

import { useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Grid3X3,
  Loader2,
  Sparkles,
  User,
} from "lucide-react";
import { ConnectionBadge, type PollingStatus } from "@/components/ConnectionBadge";
import { formatWinModeDescription, formatWinModeLabel } from "@/lib/gameLogic";
import type {
  BrandAssets,
  StorageBackendMode,
  WinMode,
} from "@/types/game";

interface ExpressRegistrationProps {
  brand: BrandAssets;
  winMode: WinMode;
  playerName: string;
  department: string;
  onPlayerNameChange: (value: string) => void;
  onDepartmentChange: (value: string) => void;
  onSubmit: (name: string, department: string) => Promise<boolean>;
  isSubmitting: boolean;
  joinError: string | null;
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
  playerName,
  department,
  onPlayerNameChange,
  onDepartmentChange,
  onSubmit,
  isSubmitting,
  joinError,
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
      setLocalError("Ingresa tu nombre completo para generar tu cartón 3×3.");
      return;
    }

    setLocalError(null);
    await onSubmit(cleanName, cleanDept);
  };

  const visibleError = localError || joinError;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

        <div className="p-6 sm:p-8">
          {/* Official BRAND Logos */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brand.officialLogo}
                alt="Grupo Tritech"
                className="h-9 w-auto object-contain"
              />
              <div className="h-7 w-px bg-slate-200" />
              <Image
                src={brand.anniversarySeal}
                alt="50+ años"
                width={38}
                height={38}
                className="h-9 w-9 object-contain"
              />
            </div>
            <ConnectionBadge
              status={connectionStatus}
              storageMode={storageMode}
              compact
            />
          </div>

          <div className="mt-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                <Grid3X3 className="h-3 w-3" />
                Cartón Rápido 3×3
              </span>
              <span className="inline-flex items-center rounded-full border border-red-100 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-[#D9232E]">
                Modo: {formatWinModeLabel(winMode)}
              </span>
            </div>

            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
              Lotería Corporativa
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {formatWinModeDescription(winMode)}. Regístrate para generar tu cartón
              único e irrepetible.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="player-name"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Nombre completo *
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
                  className="w-full rounded-2xl border border-slate-300 bg-white py-3.5 pl-10 pr-4 text-base font-medium text-slate-900 placeholder:text-slate-400 transition focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="player-department"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Área / Departamento{" "}
                <span className="font-medium normal-case text-slate-400">
                  (opcional)
                </span>
              </label>
              <div className="relative mt-1.5">
                <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
                  className="w-full rounded-2xl border border-slate-300 bg-white py-3.5 pl-10 pr-4 text-base font-medium text-slate-900 placeholder:text-slate-400 transition focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_DEPARTMENTS.map((dept) => {
                  const selected =
                    department.trim().toLowerCase() === dept.toLowerCase();
                  return (
                    <button
                      key={dept}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => onDepartmentChange(dept)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        selected
                          ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100"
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
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-4 text-base font-bold text-white shadow-sm transition hover:bg-[#022C70] active:scale-[0.985] disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Generando cartón único...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5 text-blue-200" />
                  Generar mi Cartón 3×3
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            {visibleError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-semibold text-[#D9232E]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{visibleError}</span>
              </div>
            )}
          </form>

          <p className="mt-5 text-center text-[11px] text-slate-400">
            Se asigna un solo cartón por dispositivo y se guarda automáticamente si
            recargas la página.
          </p>
        </div>
      </motion.div>
    </main>
  );
}
