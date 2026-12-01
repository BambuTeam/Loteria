"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { QrCode } from "lucide-react";
import type { BrandAssets } from "@/types/game";

interface QrGateScreenProps {
  brand: BrandAssets;
  reason: "missing-code" | "not-found" | "closed";
}

export function QrGateScreen({ brand, reason }: QrGateScreenProps) {
  const headline =
    reason === "closed"
      ? "Ronda finalizada"
      : reason === "not-found"
        ? "Código de partida no disponible"
        : "Escanea el código QR oficial del evento para obtener tu cartón";

  const description =
    reason === "closed"
      ? "Espera el código QR de la siguiente ronda."
      : reason === "not-found"
        ? "Verifica el código QR proyectado en pantalla."
        : "Usa la cámara de tu teléfono sobre el código proyectado en el salón.";

  return (
    <main className="flex min-h-dvh flex-col bg-[#F8FAFC]">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-card"
        >
          <div className="flex items-center justify-center gap-3.5">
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
              width={40}
              height={40}
              className="h-9 w-9 object-contain"
            />
          </div>

          <div className="mx-auto mt-7 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-[#F8FAFC] text-[#022C70]">
            <QrCode className="h-8 w-8" />
          </div>

          <h1 className="mt-5 text-xl font-bold leading-snug tracking-tight text-slate-900">
            {headline}
          </h1>

          <p className="mt-2 text-sm text-slate-500">{description}</p>
        </motion.div>
      </div>
    </main>
  );
}
