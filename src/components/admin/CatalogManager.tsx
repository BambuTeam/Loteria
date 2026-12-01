"use client";

import { useState } from "react";
import { Check, FolderOpen, RefreshCw } from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import type { AssetsCatalogPayload, BrandAssets, LoteriaCard } from "@/types/game";

interface CatalogManagerProps {
  deck: LoteriaCard[];
  brand: BrandAssets;
  onRescanAndSync: (newDeck: LoteriaCard[]) => Promise<void>;
}

export function CatalogManager({
  deck,
  brand,
  onRescanAndSync,
}: CatalogManagerProps) {
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleRescan = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await fetch("/api/assets", { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo escanear /api/assets");
      const data = (await res.json()) as AssetsCatalogPayload;
      await onRescanAndSync(data.elementos);
      setNotice(
        `Sincronizado: ${data.elementos.length} figuras detectadas en /public/elementos y ${data.brand.files.length} archivos en /public/BRAND.`
      );
      setTimeout(() => setNotice(null), 4000);
    } catch {
      setNotice("Error al re-escanear los assets locales.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Brand Assets Card */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Identidad Corporativa (`/public/BRAND`)
            </h2>
            <p className="text-xs text-slate-500">
              Logotipos detectados automáticamente y aplicados en cartones y proyector
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 font-mono text-xs font-bold text-[#1D4ED8]">
            {brand.files.length} archivos
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {brand.files.map((file) => {
            const isDarkPreview = /tritech_logo\.png/i.test(file.name);
            return (
              <div
                key={file.name}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div
                  className={`flex h-24 items-center justify-center p-4 ${
                    isDarkPreview ? "bg-[#022C70]" : "bg-slate-50"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={file.src}
                    alt={file.name}
                    className="max-h-16 max-w-full object-contain"
                  />
                </div>
                <div className="border-t border-slate-100 px-3 py-2">
                  <p className="truncate font-mono text-[11px] font-semibold text-slate-700">
                    {file.name}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Deck Elements Card */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <FolderOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Mazo Oficial Escaneado (`/public/elementos` — {deck.length} figuras)
              </h2>
              <p className="text-xs text-slate-500">
                Nombres y slugs generados dinámicamente desde tus archivos PNG 3D reales.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRescan}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-xl bg-[#022C70] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Escaneando..." : "Re-escanear /public/elementos"}
          </button>
        </div>

        {notice && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            <Check className="h-4 w-4" />
            {notice}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {deck.map((card) => (
            <div
              key={card.id}
              className="flex flex-col items-center rounded-2xl border border-slate-200/90 bg-slate-50/50 p-3 text-center"
            >
              <span className="self-start rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500 shadow-sm">
                #{String(card.index).padStart(2, "0")}
              </span>
              <div className="my-2">
                <CardVisual card={card} size="md" />
              </div>
              <p className="line-clamp-1 text-xs font-extrabold text-slate-900">
                {card.nombre}
              </p>
              <p className="mt-0.5 line-clamp-1 font-mono text-[10px] text-slate-400">
                {card.filename}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
