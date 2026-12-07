"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Download, Maximize2, QrCode, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

function downloadQrSvgAsPng(
  svgElement: SVGSVGElement | null,
  urlText: string,
  gameId: string
) {
  if (!svgElement) return;
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(svgElement);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const blobUrl = URL.createObjectURL(svgBlob);

  const img = new window.Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 1120;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      URL.revokeObjectURL(blobUrl);
      return;
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
    grad.addColorStop(0, "#022C70");
    grad.addColorStop(0.55, "#1D4ED8");
    grad.addColorStop(1, "#D9232E");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, 18);

    ctx.fillStyle = "#022C70";
    ctx.font = "800 40px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Lotería Corporativa 3×3", canvas.width / 2, 92);

    ctx.fillStyle = "#475569";
    ctx.font = "600 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(
      "Grupo Tritech — Escanea para recibir tu cartón",
      canvas.width / 2,
      134
    );

    ctx.drawImage(img, 130, 175, 700, 700);

    ctx.fillStyle = "#0F172A";
    ctx.font = "600 22px ui-monospace, SFMono-Regular, Consolas, monospace";
    ctx.fillText(urlText, canvas.width / 2, 955);

    ctx.fillStyle = "#64748B";
    ctx.font = "600 18px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(`Partida activa: ${gameId}`, canvas.width / 2, 1005);

    const pngUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `qr-loteria-${gameId}.png`;
    a.click();
    URL.revokeObjectURL(blobUrl);
  };
  img.src = blobUrl;
}

export function QrAccessCard({
  playUrl,
  gameId,
  onOpenModal,
}: {
  playUrl: string;
  gameId: string;
  onOpenModal: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(playUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1D4ED8]">
            <QrCode className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              QR Oficial del Evento
            </h3>
            <p className="font-mono text-[11px] font-semibold text-slate-500">
              Partida: {gameId}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenModal}
          className="inline-flex items-center gap-1 rounded-lg bg-[#022C70] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Proyectar
        </button>
      </div>

      <button
        type="button"
        onClick={onOpenModal}
        className="group relative mx-auto flex w-full items-center justify-center rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-blue-300"
        title="Clic para proyectar en pantalla gigante"
      >
        <div className="rounded-xl bg-white p-2 shadow-sm">
          <QRCodeSVG
            ref={svgRef}
            value={playUrl}
            size={184}
            level="M"
            includeMargin={true}
            fgColor="#022C70"
            bgColor="#FFFFFF"
          />
        </div>
      </button>

      <div className="mt-3 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
        {playUrl}
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              ¡Enlace copiado!
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copiar enlace
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => downloadQrSvgAsPng(svgRef.current, playUrl, gameId)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#022C70]"
        >
          <Download className="h-3.5 w-3.5" />
          Descargar PNG
        </button>
      </div>
    </div>
  );
}

interface QrAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  playUrl: string;
  gameId: string;
  onPlayUrlChange: (url: string) => void;
  playerCount: number;
  qrVisibleInProjector?: boolean;
  onToggleProjectorQr?: () => Promise<void>;
  togglingProjectorQr?: boolean;
}

export function QrAccessModal({
  isOpen,
  onClose,
  playUrl,
  gameId,
  onPlayUrlChange,
  playerCount,
  qrVisibleInProjector = true,
  onToggleProjectorQr,
  togglingProjectorQr = false,
}: QrAccessModalProps) {
  const [editingUrl, setEditingUrl] = useState(false);
  const [draftUrl, setDraftUrl] = useState(playUrl);
  const [copied, setCopied] = useState(false);
  const modalSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setDraftUrl(playUrl);
  }, [playUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleSaveUrl = () => {
    const trimmed = draftUrl.trim();
    if (trimmed) onPlayUrlChange(trimmed);
    setEditingUrl(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(playUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", duration: 0.35, bounce: 0.15 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white text-center shadow-2xl"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

            <div className="p-8">
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar modal de QR"
                className="absolute right-5 top-6 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>

              <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wide text-[#1D4ED8]">
                {playerCount}{" "}
                {playerCount === 1 ? "jugador conectado" : "jugadores conectados"}
              </span>

              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-[#022C70] sm:text-4xl">
                QR de Acceso al Evento
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Grupo Tritech · Un solo escaneo funciona para todas las dinámicas en vivo
              </p>

              <div className="mx-auto mt-6 inline-flex rounded-3xl border border-slate-200 bg-white p-4 shadow-card">
                <QRCodeSVG
                  ref={modalSvgRef}
                  value={playUrl}
                  size={300}
                  level="M"
                  includeMargin={true}
                  fgColor="#022C70"
                  bgColor="#FFFFFF"
                  className="h-56 w-56 sm:h-72 sm:w-72"
                />
              </div>

              {onToggleProjectorQr && (
                <div className="mx-auto mt-5 flex max-w-md items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-[#F8FAFC] px-4 py-3 text-left">
                  <div>
                    <p className="font-display text-sm font-bold text-slate-900">
                      Visible en Proyector
                    </p>
                    <p className="text-xs text-slate-500">
                      {qrVisibleInProjector
                        ? "El QR se muestra en la pantalla gigante"
                        : "Oculto en pantalla gigante (muestra jugadores activos)"}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={qrVisibleInProjector}
                    disabled={togglingProjectorQr}
                    onClick={onToggleProjectorQr}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                      qrVisibleInProjector ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        qrVisibleInProjector ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              )}

              <div className="mt-5 flex flex-col items-center gap-3">
                {editingUrl ? (
                  <div className="flex w-full max-w-md items-center gap-2">
                    <input
                      type="url"
                      value={draftUrl}
                      onChange={(e) => setDraftUrl(e.target.value)}
                      placeholder="https://loteria-tritech.vercel.app/?game=tritech-2026"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveUrl}
                      className="rounded-xl bg-[#022C70] px-4 py-2 text-sm font-bold text-white hover:bg-[#1D4ED8]"
                    >
                      Aplicar
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 font-mono text-xs font-semibold text-slate-700 sm:text-sm">
                      {playUrl}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {copied ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          Copiar enlace de jugador
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadQrSvgAsPng(modalSvgRef.current, playUrl, gameId)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-2 text-sm font-bold text-white hover:bg-[#022C70]"
                    >
                      <Download className="h-4 w-4" />
                      Descargar QR (PNG)
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingUrl(true)}
                      className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline"
                    >
                      Cambiar dominio
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
