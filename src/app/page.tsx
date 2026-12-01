import { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { PlayerApp } from "@/components/player/PlayerApp";
import { scanLocalAssets } from "@/lib/assetsScanner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lotería Corporativa 3×3 — Grupo Tritech / FUCHS",
  description:
    "Escanea el código QR oficial del evento para obtener tu cartón 3×3 único y jugar en tiempo real.",
};

function PlayerFallback() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
      <Loader2 className="h-8 w-8 animate-spin text-[#1D4ED8]" />
      <p className="text-sm font-medium text-slate-500">
        Cargando Lotería Corporativa...
      </p>
    </main>
  );
}

export default function HomePage() {
  const initialAssets = scanLocalAssets();
  return (
    <Suspense fallback={<PlayerFallback />}>
      <PlayerApp initialAssets={initialAssets} />
    </Suspense>
  );
}
