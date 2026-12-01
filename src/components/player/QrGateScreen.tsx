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
      ? "Esta ronda ha finalizado"
      : reason === "not-found"
        ? "Código de partida no disponible"
        : "Escanea el código QR oficial del evento para obtener tu cartón";

  const description =
    reason === "closed"
      ? "Espera a que el animador proyecte el código QR de la siguiente ronda o escanea el QR oficial del evento."
      : reason === "not-found"
        ? "Verifica que hayas escaneado el código QR proyectado actualmente en la pantalla del evento."
        : "Apunta la cámara de tu celular al código QR proyectado en pantalla para recibir tu cartón 3×3 único.";

  return (
    <main className="flex min-h-dvh flex-col bg-[#F8FAFC]">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-card sm:p-9"
        >
          {/* Corporate Logos */}
          <div className="flex items-center justify-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand.officialLogo}
              alt="Grupo Tritech"
              className="h-10 w-auto object-contain"
            />
            <div className="h-8 w-px bg-slate-200" />
            <Image
              src={brand.anniversarySeal}
              alt="50+ años"
              width={44}
              height={44}
              className="h-10 w-10 object-contain"
            />
          </div>

          <div className="mx-auto mt-7 flex h-20 w-20 items-center justify-center rounded-3xl border border-blue-100 bg-blue-50/80 text-[#1D4ED8]">
            <QrCode className="h-10 w-10" />
          </div>

          <span className="mt-5 inline-flex items-center rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
            Lotería Corporativa · Grupo Tritech / FUCHS
          </span>

          <h1 className="mt-3 text-xl font-extrabold leading-snug tracking-tight text-slate-900 sm:text-2xl">
            {headline}
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-slate-500">
            {description}
          </p>
        </motion.div>
      </div>
    </main>
  );
}
