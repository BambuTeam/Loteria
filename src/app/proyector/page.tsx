import { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { ProjectorScreen } from "@/components/projector/ProjectorScreen";
import { scanLocalAssets } from "@/lib/assetsScanner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Proyector en Vivo — Lotería Corporativa Grupo Tritech / FUCHS",
  description:
    "Pantalla de proyección 16:9 en tiempo real para eventos corporativos de Grupo Tritech / FUCHS.",
  robots: {
    index: false,
    follow: false,
  },
};

function ProjectorFallback() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
      <Loader2 className="h-10 w-10 animate-spin text-[#1D4ED8]" />
      <p className="text-base font-semibold text-slate-500">
        Preparando pantalla de proyección...
      </p>
    </main>
  );
}

export default function ProyectorPage() {
  const initialAssets = scanLocalAssets();
  return (
    <Suspense fallback={<ProjectorFallback />}>
      <ProjectorScreen initialAssets={initialAssets} />
    </Suspense>
  );
}
