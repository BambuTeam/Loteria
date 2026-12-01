"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Grid3X3,
  Loader2,
  Maximize,
  Minimize,
  Minus,
  QrCode,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { CardVisual } from "@/components/CardVisual";
import { useGamePolling } from "@/hooks/useRoomState";
import { fireWinnerConfetti } from "@/lib/confetti";
import { buildCardMap, formatWinModeLabel } from "@/lib/gameLogic";
import { playCardReveal, playWinnerFanfare } from "@/lib/sound";
import { speakCardAnnouncement, stopSpeech } from "@/lib/speech";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type { AssetsCatalogPayload, WinnerEntry } from "@/types/game";

const DEFAULT_PROJECTOR_GAME_ID = "tritech-2026";

function sanitizeGameParam(raw: string | null): string | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  return clean || null;
}

interface ProjectorScreenProps {
  initialAssets: AssetsCatalogPayload;
}

export function ProjectorScreen({ initialAssets }: ProjectorScreenProps) {
  const searchParams = useSearchParams();
  const requestedGameId = sanitizeGameParam(
    searchParams.get("game") ??
      searchParams.get("mesa") ??
      searchParams.get("gameId")
  );
  const activeGameId = requestedGameId || DEFAULT_PROJECTOR_GAME_ID;

  const [originUrl, setOriginUrl] = useState(
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") || ""
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [activeCelebration, setActiveCelebration] = useState<WinnerEntry | null>(
    null
  );

  const hideControlsTimerRef = useRef<number | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const lastAnnouncedCardKeyRef = useRef<string | null>(null);
  const seenWinnerKeysRef = useRef<Set<string>>(new Set());
  const hasSeededInitialStateRef = useRef(false);

  // Fast 1.5s read-only polling for near-instant projector sync
  const { data: gameState, loading } = useGamePolling({
    gameId: activeGameId,
    intervalMs: 1500,
    enabled: Boolean(activeGameId),
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
    }
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Auto-hide discreet corner controls after 2.8s of cursor inactivity
  useEffect(() => {
    const revealControls = () => {
      setControlsVisible(true);
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2800);
    };

    revealControls();
    window.addEventListener("mousemove", revealControls);
    window.addEventListener("touchstart", revealControls);
    return () => {
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
      window.removeEventListener("mousemove", revealControls);
      window.removeEventListener("touchstart", revealControls);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (celebrationTimerRef.current) {
        window.clearTimeout(celebrationTimerRef.current);
      }
      stopSpeech();
    };
  }, []);

  const cardMap = useMemo(
    () => buildCardMap(initialAssets.elementos),
    [initialAssets.elementos]
  );

  const meta = gameState?.exists ? gameState.metadata : null;
  const playersCount = gameState?.players.length ?? 0;

  const currentCard = useMemo(() => {
    if (!meta?.currentCardId) return null;
    return cardMap.get(meta.currentCardId) ?? null;
  }, [meta?.currentCardId, cardMap]);

  const recentCalledCards = useMemo(() => {
    if (!meta) return [];
    return [...meta.calledCards]
      .map((cardId, idx) => ({
        cardId,
        turn: idx + 1,
        card: cardMap.get(cardId),
      }))
      .reverse();
  }, [meta, cardMap]);

  // Announce newly drawn card (and auto-close any lingering winner overlay when next card drops)
  useEffect(() => {
    if (!meta) return;

    const cardKey = meta.currentCardId
      ? `${meta.activeRoundId}_${meta.calledCards.length}_${meta.currentCardId}`
      : null;

    if (!hasSeededInitialStateRef.current) {
      hasSeededInitialStateRef.current = true;
      lastAnnouncedCardKeyRef.current = cardKey;
      for (const w of Object.values(meta.winners)) {
        seenWinnerKeysRef.current.add(
          `${meta.activeRoundId}_${w.place}_${w.confirmedAt}`
        );
      }
      return;
    }

    if (cardKey && cardKey !== lastAnnouncedCardKeyRef.current) {
      lastAnnouncedCardKeyRef.current = cardKey;
      setActiveCelebration(null);
      if (currentCard) {
        if (voiceEnabled) {
          playCardReveal(true);
          speakCardAnnouncement(currentCard.nombre, { enabled: true });
        }
      }
    }
  }, [meta, currentCard, voiceEnabled]);

  // Detect newly confirmed winners and trigger giant celebration overlay + confetti
  useEffect(() => {
    if (!meta || !hasSeededInitialStateRef.current) return;

    const sortedWinners = Object.values(meta.winners).sort(
      (a, b) => b.confirmedAt - a.confirmedAt
    );

    for (const winner of sortedWinners) {
      const key = `${meta.activeRoundId}_${winner.place}_${winner.confirmedAt}`;
      if (!seenWinnerKeysRef.current.has(key)) {
        seenWinnerKeysRef.current.add(key);
        setActiveCelebration(winner);
        fireWinnerConfetti("projector");
        if (voiceEnabled) {
          playWinnerFanfare(true);
          speakCardAnnouncement(
            `¡Tenemos Lotería! ${formatPlaceLabel(winner.place)} para ${winner.playerName}`,
            { enabled: true }
          );
        }
        if (celebrationTimerRef.current) {
          window.clearTimeout(celebrationTimerRef.current);
        }
        celebrationTimerRef.current = window.setTimeout(() => {
          setActiveCelebration(null);
        }, 14000);
        break;
      }
    }
  }, [meta, voiceEnabled]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const joinUrl = useMemo(() => {
    const base =
      originUrl ||
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
      "https://loteria-tritech.vercel.app";
    return `${base}/?game=${encodeURIComponent(activeGameId)}`;
  }, [originUrl, activeGameId]);

  if (loading && !gameState) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#F8FAFC] p-6">
        <Loader2 className="h-10 w-10 animate-spin text-[#1D4ED8]" />
        <p className="text-base font-semibold text-slate-500">
          Conectando pantalla de proyección...
        </p>
      </main>
    );
  }

  // Minimalist Standby Screen if game does not exist yet (zero admin links)
  if (!meta) {
    return (
      <main className="flex min-h-dvh flex-col bg-[#F8FAFC]">
        <div className="h-2 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="flex items-center gap-5 rounded-3xl border border-slate-200 bg-white px-8 py-5 shadow-soft">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.officialLogo}
              alt="Grupo Tritech"
              className="h-14 w-auto object-contain"
            />
            <div className="h-12 w-px bg-slate-200" />
            <Image
              src={initialAssets.brand.anniversarySeal}
              alt="50+ años"
              width={60}
              height={60}
              className="h-14 w-14 object-contain"
            />
          </div>

          <h1 className="mt-8 text-4xl font-black tracking-tight text-[#022C70]">
            Lotería Corporativa Grupo Tritech · FUCHS
          </h1>
          <p className="mt-3 max-w-xl text-lg font-medium text-slate-500">
            Esperando a que inicie la partida{" "}
            <span className="rounded-lg bg-slate-200/70 px-2.5 py-0.5 font-mono text-base font-bold text-slate-800">
              {activeGameId}
            </span>
            . Esta pantalla se sincronizará automáticamente en cuanto comience el
            evento.
          </p>
        </div>
      </main>
    );
  }

  const isWaiting = meta.status === "WAITING" || meta.calledCards.length === 0;
  const calledCount = meta.calledCards.length;
  const totalCount = meta.totalDeckCount;
  const winnersList = Object.values(meta.winners).sort(
    (a, b) => a.place - b.place
  );

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#F8FAFC] lg:h-dvh lg:overflow-hidden select-none">
      {/* Top Corporate Stripe */}
      <div className="h-2 w-full shrink-0 bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

      {/* 16:9 High-Contrast Corporate Header */}
      <header className="shrink-0 border-b border-slate-200/90 bg-white px-6 py-3.5 shadow-sm">
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-4">
          {/* Brand Logos: Grupo Tritech + 50+ Años + FUCHS */}
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.officialLogo}
              alt="Grupo Tritech"
              className="h-10 w-auto object-contain xl:h-12"
            />
            <div className="h-9 w-px bg-slate-200" />
            <Image
              src={initialAssets.brand.anniversarySeal}
              alt="50+ años"
              width={48}
              height={48}
              className="h-10 w-10 object-contain xl:h-12 xl:w-12"
            />
            <span className="hidden rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-black tracking-wider text-[#D9232E] sm:inline-flex">
              FUCHS
            </span>
          </div>

          {/* Center Large Active Win Mode Indicator */}
          <div
            className={cn(
              "inline-flex items-center gap-3 rounded-2xl px-6 py-2.5 text-white shadow-sm transition-colors",
              meta.winMode === "THREE_IN_A_ROW" ? "bg-[#1D4ED8]" : "bg-[#022C70]"
            )}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15">
              {meta.winMode === "THREE_IN_A_ROW" ? (
                <Minus className="h-5 w-5 rotate-[-45deg] stroke-[3]" />
              ) : (
                <Grid3X3 className="h-5 w-5" />
              )}
            </span>
            <span className="text-lg font-black uppercase tracking-wider xl:text-2xl">
              MODO: {formatWinModeLabel(meta.winMode)}
            </span>
          </div>

          {/* Right Counter */}
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Cartas Cantadas
              </p>
              <p className="font-mono text-2xl font-black tracking-tight text-[#022C70] xl:text-3xl">
                {calledCount}{" "}
                <span className="text-slate-400">/ {totalCount}</span>
              </p>
            </div>
            <span
              title="Sincronizado en vivo"
              className="h-3 w-3 rounded-full bg-emerald-500 ring-4 ring-emerald-100"
            />
          </div>
        </div>
      </header>

      {/* Main 16:9 Split Layout — 70% Left (Active Card) / 30% Right (Permanent QR + History) */}
      <main className="mx-auto grid w-full max-w-[1800px] flex-1 grid-cols-1 gap-5 p-5 lg:min-h-0 lg:grid-cols-[7fr_3fr]">
        {/* LEFT 70%: Active Card Stage */}
        <section className="relative flex min-h-[460px] flex-col items-center justify-center overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-card lg:min-h-0 xl:p-10">
          {/* Subtle Corporate Watermark Corner */}
          <div className="pointer-events-none absolute -right-12 -bottom-12 opacity-[0.04]">
            <Image
              src={initialAssets.brand.isotipo}
              alt=""
              width={320}
              height={320}
              className="h-72 w-72 object-contain"
            />
          </div>

          <AnimatePresence mode="wait">
            {isWaiting || !currentCard ? (
              <motion.div
                key="waiting-stage"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.35 }}
                className="relative z-10 flex max-w-2xl flex-col items-center text-center"
              >
                <div className="flex items-center gap-5">
                  <div className="flex h-28 w-28 items-center justify-center rounded-3xl border border-blue-100 bg-blue-50/70 p-4 shadow-soft xl:h-32 xl:w-32">
                    <Image
                      src={initialAssets.brand.isotipo}
                      alt="Grupo Tritech"
                      width={110}
                      height={110}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <Image
                    src={initialAssets.brand.anniversarySeal}
                    alt="50+ años"
                    width={110}
                    height={110}
                    className="h-24 w-24 object-contain xl:h-28 xl:w-28"
                  />
                </div>

                <span className="mt-7 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 text-sm font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                  <Sparkles className="h-4 w-4 text-[#D9232E]" />
                  Lotería Digital Corporativa 3×3
                </span>

                <h1 className="mt-5 text-4xl font-black tracking-tight text-[#022C70] xl:text-6xl">
                  ¡Bienvenidos!
                </h1>
                <p className="mt-4 text-xl font-medium leading-relaxed text-slate-600 xl:text-2xl">
                  Escanea el código QR a tu derecha para obtener tu{" "}
                  <strong className="text-[#022C70]">cartón 3×3 único</strong>.
                  Comenzamos en unos momentos.
                </p>

                <div className="mt-8 inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-6 py-3">
                  <Users className="h-6 w-6 text-[#1D4ED8]" />
                  <span className="text-xl font-extrabold text-slate-900">
                    {playersCount}{" "}
                    {playersCount === 1
                      ? "participante listo"
                      : "participantes listos"}
                  </span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`active-card-${currentCard.id}-${calledCount}`}
                initial={{ opacity: 0, scale: 0.84, y: 28 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -20 }}
                transition={{ type: "spring", stiffness: 260, damping: 22 }}
                className="relative z-10 flex w-full max-w-2xl flex-col items-center text-center"
              >
                {/* Turn & Catalog Badges */}
                <div className="flex items-center gap-3">
                  <span className="rounded-2xl bg-[#D9232E] px-5 py-2 text-lg font-black uppercase tracking-wider text-white shadow-sm xl:text-xl">
                    Carta #{calledCount}
                  </span>
                  <span className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 font-mono text-base font-bold text-slate-600 xl:text-lg">
                    Figura #{String(currentCard.index).padStart(2, "0")}
                  </span>
                </div>

                {/* Giant High-Res 3D Artwork */}
                <div className="my-6 flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64 xl:h-80 xl:w-80 2xl:h-96 2xl:w-96">
                  <Image
                    src={currentCard.imagen}
                    alt={currentCard.nombre}
                    width={480}
                    height={480}
                    sizes="(min-width: 1280px) 384px, 256px"
                    priority
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-md"
                  />
                </div>

                {/* Giant High-Contrast Card Name */}
                <h1 className="text-4xl font-black tracking-tight text-[#022C70] sm:text-5xl xl:text-6xl 2xl:text-7xl">
                  {currentCard.nombre}
                </h1>

                {currentCard.frase_grito && (
                  <p className="mt-4 max-w-xl text-xl font-medium text-slate-500 xl:text-2xl">
                    “{currentCard.frase_grito}”
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Podium Footer inside Main Stage if winners exist */}
          {winnersList.length > 0 && (
            <div className="absolute inset-x-6 bottom-5 z-10 flex flex-wrap items-center justify-center gap-3">
              {winnersList.map((w) => (
                <div
                  key={w.place}
                  className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50/95 px-4 py-1.5 text-sm font-bold text-amber-950 shadow-sm backdrop-blur-sm"
                >
                  <Trophy className="h-4 w-4 text-amber-600" />
                  <span>{formatPlaceLabel(w.place)}:</span>
                  <span className="font-black">{w.playerName}</span>
                  <span className="font-mono text-xs text-amber-700">
                    ({formatCardNumber(w.cartonNumber)})
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT 30%: Permanent QR Block + Recent Called Cards Strip */}
        <aside className="flex flex-col gap-4 lg:min-h-0">
          {/* Always-Visible QR Card */}
          <div className="shrink-0 rounded-3xl border border-slate-200/90 bg-white p-5 text-center shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                <QrCode className="h-4 w-4" />
                ¡Únete ahora!
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#022C70]">
                <Users className="h-3.5 w-3.5 text-[#1D4ED8]" />
                {playersCount} conectados
              </span>
            </div>

            <div className="mx-auto mt-3 inline-flex rounded-2xl border-2 border-blue-100 bg-white p-2 shadow-sm">
              <QRCodeSVG
                value={joinUrl}
                size={188}
                level="M"
                includeMargin={true}
                fgColor="#022C70"
                bgColor="#FFFFFF"
                className="h-44 w-44 xl:h-48 xl:w-48"
              />
            </div>

            <p className="mt-3 text-sm font-extrabold leading-snug text-slate-900">
              Escanea para obtener tu cartón 3×3
            </p>
            <p className="mt-1 truncate font-mono text-[11px] font-medium text-slate-400">
              {joinUrl}
            </p>
          </div>

          {/* Chronological Recent Called Cards Strip */}
          <div className="flex min-h-[200px] flex-1 flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-4 shadow-soft lg:min-h-0">
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Últimas Cartas Cantadas
              </h2>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                {recentCalledCards.length}
              </span>
            </div>

            {recentCalledCards.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs font-medium text-slate-400">
                Aquí aparecerá el historial en vivo conforme salgan las cartas.
              </div>
            ) : (
              <div className="grid flex-1 auto-rows-max grid-cols-2 gap-2.5 overflow-y-auto pr-1">
                {recentCalledCards.map(({ cardId, turn, card }) => {
                  if (!card) return null;
                  const isLatest = cardId === meta.currentCardId;
                  return (
                    <div
                      key={`${cardId}-${turn}`}
                      className={cn(
                        "flex items-center gap-2.5 rounded-2xl border-2 p-2 transition",
                        isLatest
                          ? "border-[#D9232E] bg-red-50/50 shadow-sm"
                          : "border-slate-100 bg-slate-50/70"
                      )}
                    >
                      <CardVisual card={card} size="xs" className="h-10 w-10" />
                      <div className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "font-mono text-[10px] font-extrabold",
                            isLatest ? "text-[#D9232E]" : "text-slate-400"
                          )}
                        >
                          #{turn}
                        </span>
                        <p className="line-clamp-2 text-xs font-bold leading-tight text-slate-900">
                          {card.nombre}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Discreet Auto-Hiding Floating Fullscreen & Voice Controls (zero admin links) */}
      <div
        className={cn(
          "fixed right-5 bottom-5 z-30 flex items-center gap-2 transition-opacity duration-300",
          controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <button
          type="button"
          onClick={() => setVoiceEnabled((prev) => !prev)}
          title={
            voiceEnabled
              ? "Desactivar voz en proyector"
              : "Activar locutor de voz en proyector"
          }
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition",
            voiceEnabled
              ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
              : "border-slate-200 bg-white/90 text-slate-700 hover:bg-white"
          )}
        >
          {voiceEnabled ? (
            <>
              <Volume2 className="h-4 w-4" />
              Voz ON
            </>
          ) : (
            <>
              <VolumeX className="h-4 w-4" />
              Voz OFF
            </>
          )}
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-4 py-2 text-xs font-bold text-[#022C70] shadow-lg backdrop-blur-md transition hover:bg-white"
        >
          {isFullscreen ? (
            <>
              <Minimize className="h-4 w-4" />
              Salir
            </>
          ) : (
            <>
              <Maximize className="h-4 w-4" />
              Pantalla Completa
            </>
          )}
        </button>
      </div>

      {/* Giant Corporate Winner Celebration Overlay */}
      <AnimatePresence>
        {activeCelebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveCelebration(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#022C70]/80 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.82, opacity: 0, y: 24 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", stiffness: 280, damping: 22 }}
              className="w-full max-w-3xl overflow-hidden rounded-[2rem] border-2 border-white/20 bg-white text-center shadow-2xl"
            >
              <div className="h-2.5 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

              <div className="px-10 py-12">
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-[#022C70] via-[#1D4ED8] to-[#15AE83] text-white shadow-xl">
                  <Trophy className="h-12 w-12" />
                </div>

                <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#D9232E] px-5 py-1.5 text-base font-black uppercase tracking-widest text-white">
                  <Sparkles className="h-4 w-4" />
                  ¡TENEMOS LOTERÍA!
                </span>

                <p className="mt-5 text-2xl font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                  {formatPlaceLabel(activeCelebration.place)} ·{" "}
                  {formatWinModeLabel(activeCelebration.winMode)}
                </p>

                <h2 className="mt-3 text-5xl font-black tracking-tight text-slate-900 sm:text-6xl">
                  {activeCelebration.playerName}
                </h2>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <span className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-2 text-xl font-bold text-slate-700">
                    {activeCelebration.department}
                  </span>
                  <span className="rounded-2xl bg-[#022C70] px-5 py-2 font-mono text-xl font-black text-white">
                    CARTÓN {formatCardNumber(activeCelebration.cartonNumber)}
                  </span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
