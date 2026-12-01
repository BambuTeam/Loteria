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
      <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-white p-8 text-center shadow-card"
        >
          <motion.div
            aria-hidden="true"
            animate={{ rotate: [-1.5, 1.5, -1.5] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: "top center" }}
            className="pointer-events-none absolute top-0 right-3 select-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand.christmasOrnaments}
              alt=""
              draggable={false}
              className="h-16 w-auto object-contain sm:h-20"
            />
          </motion.div>

          <div className="flex items-center justify-center gap-3">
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
              width={36}
              height={36}
              className="h-8 w-8 object-contain"
            />
          </div>

          <div className="mt-4 flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand.christmasTitle}
              alt="Convivio Navideño"
              draggable={false}
              className="h-14 w-auto max-w-full object-contain sm:h-16"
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
