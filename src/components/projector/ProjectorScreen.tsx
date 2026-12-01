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

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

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
      if (currentCard && voiceEnabled) {
        playCardReveal(true);
        speakCardAnnouncement(currentCard.nombre, { enabled: true });
      }
    }
  }, [meta, currentCard, voiceEnabled]);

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
            `Tenemos Lotería. ${formatPlaceLabel(winner.place)} para ${winner.playerName}`,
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
      // Ignore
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
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#1D4ED8]" />
        <p className="text-sm font-medium text-slate-500">
          Conectando pantalla...
        </p>
      </main>
    );
  }

  if (!meta) {
    return (
      <main className="relative flex min-h-dvh flex-col overflow-hidden bg-[#F8FAFC]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

        <motion.div
          aria-hidden="true"
          animate={{ rotate: [-1.5, 1.5, -1.5] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "top center" }}
          className="pointer-events-none absolute top-0 right-6 z-20 select-none"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={initialAssets.brand.christmasOrnaments}
            alt=""
            draggable={false}
            className="h-24 w-auto object-contain xl:h-28"
          />
        </motion.div>

        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="pointer-events-none mb-3 select-none">
            <Image
              src={initialAssets.brand.christmasGarland}
              alt=""
              width={560}
              height={315}
              sizes="340px"
              priority
              draggable={false}
              className="h-auto w-72 object-contain sm:w-80"
            />
          </div>

          <div className="flex items-center gap-5 rounded-3xl border border-[#D4AF37]/40 bg-white px-8 py-5 shadow-soft">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.officialLogo}
              alt="Grupo Tritech"
              className="h-12 w-auto object-contain"
            />
            <div className="h-10 w-px bg-slate-200" />
            <Image
              src={initialAssets.brand.anniversarySeal}
              alt="50+ años"
              width={52}
              height={52}
              className="h-12 w-12 object-contain"
            />
          </div>

          <div className="mt-6 flex items-center justify-center gap-6 sm:gap-10">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
            >
              <Image
                src={initialAssets.brand.christmasDrumTree}
                alt="Tambor navideño"
                width={220}
                height={220}
                sizes="112px"
                draggable={false}
                className="h-24 w-24 object-contain sm:h-28 sm:w-28"
              />
            </motion.div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.christmasTitle}
              alt="Convivio Navideño"
              draggable={false}
              className="h-16 w-auto object-contain sm:h-20"
            />

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
            >
              <Image
                src={initialAssets.brand.christmasLantern}
                alt="Farolito navideño"
                width={220}
                height={220}
                sizes="112px"
                draggable={false}
                className="h-24 w-24 object-contain sm:h-28 sm:w-28"
              />
            </motion.div>
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
            Lotería Grupo Tritech
          </h1>
          <p className="mt-2 max-w-md text-base text-slate-500">
            En espera de iniciar la partida{" "}
            <span className="font-mono font-semibold text-slate-700">
              {activeGameId}
            </span>
            .
          </p>
        </div>

        {/* Bottom-left & bottom-right pine corners (Adorno2) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-0 left-0 z-10 select-none opacity-90"
        >
          <Image
            src={initialAssets.brand.christmasCorner}
            alt=""
            width={280}
            height={280}
            sizes="144px"
            draggable={false}
            className="h-28 w-28 object-contain xl:h-36 xl:w-36"
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none fixed right-0 bottom-0 z-10 select-none opacity-90"
        >
          <Image
            src={initialAssets.brand.christmasCorner}
            alt=""
            width={280}
            height={280}
            sizes="144px"
            draggable={false}
            className="h-28 w-28 scale-x-[-1] object-contain xl:h-36 xl:w-36"
          />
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
  const modeLabel =
    meta.winMode === "THREE_IN_A_ROW" ? "MODO: 3 EN LÍNEA" : "MODO: CARTÓN LLENO";

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#F8FAFC] lg:h-dvh lg:overflow-hidden select-none">
      <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

      {/* Hanging Christmas Ornaments — clean top-right canvas detail */}
      <motion.div
        aria-hidden="true"
        animate={{ rotate: [-1.5, 1.5, -1.5] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        style={{ transformOrigin: "top center" }}
        className="pointer-events-none fixed top-0 right-4 z-20 select-none xl:right-6"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={initialAssets.brand.christmasOrnaments}
          alt=""
          draggable={false}
          className="h-20 w-auto object-contain xl:h-24"
        />
      </motion.div>

      {/* Minimalist 16:9 Header */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-5 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-x-5 gap-y-3 pr-16 sm:pr-20 xl:pr-24">
          <div className="flex items-center gap-3.5 sm:gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.officialLogo}
              alt="Grupo Tritech"
              className="h-9 w-auto object-contain xl:h-11"
            />
            <div className="h-7 w-px bg-slate-200" />
            <Image
              src={initialAssets.brand.anniversarySeal}
              alt="50+ años"
              width={44}
              height={44}
              className="h-9 w-9 object-contain xl:h-11 xl:w-11"
            />
            <div className="hidden h-8 w-px bg-[#D4AF37]/45 sm:block" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.christmasTitle}
              alt="Convivio Navideño"
              draggable={false}
              className="h-11 w-auto object-contain sm:h-12 xl:h-14"
            />
          </div>

          <div
            className={cn(
              "inline-flex items-center gap-2.5 rounded-xl px-5 py-2 text-white",
              meta.winMode === "THREE_IN_A_ROW" ? "bg-[#1D4ED8]" : "bg-[#022C70]"
            )}
          >
            {meta.winMode === "THREE_IN_A_ROW" ? (
              <Minus className="h-4 w-4 rotate-[-45deg] stroke-[3]" />
            ) : (
              <Grid3X3 className="h-4 w-4" />
            )}
            <span className="text-base font-bold tracking-wide xl:text-xl">
              {modeLabel}
            </span>
            <span className="ml-1 rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold">
              Ronda {meta.roundNumber}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Cartas
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 xl:text-3xl">
                {calledCount}{" "}
                <span className="text-slate-400">/ {totalCount}</span>
              </p>
            </div>
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </div>
        </div>
      </header>

      {/* Main 16:9 Split Grid — 70% Left / 30% Right */}
      <main className="mx-auto grid w-full max-w-[1800px] flex-1 grid-cols-1 gap-5 p-5 lg:min-h-0 lg:grid-cols-[7fr_3fr]">
        {/* LEFT 70%: Active Card Stage */}
        <section className="relative flex min-h-[460px] flex-col items-center justify-center overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-white p-6 shadow-soft lg:min-h-0 xl:p-10">
          {/* Gala pine corners anchored cleanly to bottom corners of stage (Adorno2) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 -left-2 z-0 select-none opacity-90"
          >
            <Image
              src={initialAssets.brand.christmasCorner}
              alt=""
              width={280}
              height={280}
              sizes="(min-width: 1280px) 152px, 112px"
              draggable={false}
              className="h-28 w-28 object-contain xl:h-38 xl:w-38"
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 -bottom-2 z-0 select-none opacity-90"
          >
            <Image
              src={initialAssets.brand.christmasCorner}
              alt=""
              width={280}
              height={280}
              sizes="(min-width: 1280px) 152px, 112px"
              draggable={false}
              className="h-28 w-28 scale-x-[-1] object-contain xl:h-38 xl:w-38"
            />
          </div>

          <AnimatePresence mode="wait">
            {isWaiting || !currentCard ? (
              <motion.div
                key="waiting-stage"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.28 }}
                className="relative z-10 flex max-w-2xl flex-col items-center text-center"
              >
                <div className="flex items-end justify-center gap-6 sm:gap-10">
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45 }}
                  >
                    <Image
                      src={initialAssets.brand.christmasDrumTree}
                      alt="Tambor navideño"
                      width={280}
                      height={280}
                      sizes="(min-width: 1280px) 152px, 112px"
                      priority
                      draggable={false}
                      className="h-28 w-28 object-contain xl:h-36 xl:w-36"
                    />
                  </motion.div>

                  <div className="flex flex-col items-center gap-3">
                    <div className="flex items-center gap-4">
                      <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 xl:h-24 xl:w-24">
                        <Image
                          src={initialAssets.brand.isotipo}
                          alt="Grupo Tritech"
                          width={96}
                          height={96}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <Image
                        src={initialAssets.brand.anniversarySeal}
                        alt="50+ años"
                        width={96}
                        height={96}
                        className="h-20 w-20 object-contain xl:h-24 xl:w-24"
                      />
                    </div>
                  </div>

                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.1 }}
                  >
                    <Image
                      src={initialAssets.brand.christmasLantern}
                      alt="Farolito navideño"
                      width={280}
                      height={280}
                      sizes="(min-width: 1280px) 152px, 112px"
                      priority
                      draggable={false}
                      className="h-28 w-28 object-contain xl:h-36 xl:w-36"
                    />
                  </motion.div>
                </div>

                <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-[#1D4ED8]">
                  Ronda {meta.roundNumber} · {formatWinModeLabel(meta.winMode)}
                </p>

                <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900 xl:text-5xl">
                  Escanea el QR para comenzar
                </h1>
                <p className="mt-3 text-lg text-slate-500 xl:text-xl">
                  Cada participante recibe un cartón 3×3 único en su celular.
                </p>

                <div className="mt-7 inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-5 py-2.5">
                  <Users className="h-5 w-5 text-[#022C70]" />
                  <span className="text-lg font-semibold tabular-nums text-slate-900">
                    {playersCount}{" "}
                    {playersCount === 1 ? "conectado" : "conectados"}
                  </span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`active-card-${currentCard.id}-${calledCount}`}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: "spring", stiffness: 320, damping: 28 }}
                className="relative z-10 flex w-full max-w-2xl flex-col items-center text-center"
              >
                <span className="rounded-xl bg-[#D9232E] px-4 py-1.5 font-mono text-base font-bold tabular-nums text-white xl:text-lg">
                  Carta #{calledCount}
                </span>

                <div className="my-6 flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64 xl:h-80 xl:w-80 2xl:h-96 2xl:w-96">
                  <Image
                    src={currentCard.imagen}
                    alt={currentCard.nombre}
                    width={480}
                    height={480}
                    sizes="(min-width: 1280px) 384px, 256px"
                    priority
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-sm"
                  />
                </div>

                <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl xl:text-6xl 2xl:text-7xl">
                  {currentCard.nombre}
                </h1>
              </motion.div>
            )}
          </AnimatePresence>

          {winnersList.length > 0 && (
            <div className="absolute inset-x-6 bottom-5 flex flex-wrap items-center justify-center gap-2.5">
              {winnersList.map((w) => (
                <div
                  key={w.place}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-4 py-1.5 text-sm font-semibold text-slate-900 shadow-soft"
                >
                  <Trophy className="h-4 w-4 text-[#022C70]" />
                  <span className="text-[#1D4ED8]">
                    {formatPlaceLabel(w.place)}
                  </span>
                  <span>{w.playerName}</span>
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {formatCardNumber(w.cartonNumber)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT 30%: Permanent QR + Recent History */}
        <aside className="flex flex-col gap-4 lg:min-h-0">
          <div className="shrink-0 overflow-hidden rounded-3xl border border-[#D4AF37]/45 bg-white px-5 pt-2 pb-5 text-center shadow-soft">
            {/* Festive pine garland crowning the permanent QR card (Adorno1) */}
            <div className="pointer-events-none mb-1 flex justify-center select-none">
              <Image
                src={initialAssets.brand.christmasGarland}
                alt=""
                width={420}
                height={236}
                sizes="224px"
                draggable={false}
                className="h-auto w-48 object-contain xl:w-56"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#022C70]">
                Únete al juego
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-slate-500">
                <Users className="h-3.5 w-3.5" />
                {playersCount}
              </span>
            </div>

            <div className="mx-auto mt-2.5 inline-flex rounded-2xl border border-slate-200 bg-white p-2">
              <QRCodeSVG
                value={joinUrl}
                size={188}
                level="M"
                includeMargin={true}
                fgColor="#022C70"
                bgColor="#FFFFFF"
                className="h-40 w-40 xl:h-44 xl:w-44"
              />
            </div>

            <p className="mt-2.5 text-sm font-semibold text-slate-900">
              Escanea para obtener tu cartón 3×3
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
              {joinUrl}
            </p>
          </div>

          <div className="flex min-h-[200px] flex-1 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-soft lg:min-h-0">
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Historial
              </h2>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
                {recentCalledCards.length}
              </span>
            </div>

            {recentCalledCards.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-center text-xs text-slate-400">
                Sin cartas cantadas
              </div>
            ) : (
              <div className="grid flex-1 auto-rows-max grid-cols-2 gap-2 overflow-y-auto pr-1">
                {recentCalledCards.map(({ cardId, turn, card }) => {
                  if (!card) return null;
                  const isLatest = cardId === meta.currentCardId;
                  return (
                    <div
                      key={`${cardId}-${turn}`}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border p-2",
                        isLatest
                          ? "border-[#D9232E] bg-red-50/40"
                          : "border-slate-200/80 bg-[#F8FAFC]"
                      )}
                    >
                      <CardVisual card={card} size="xs" className="h-9 w-9" />
                      <div className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "font-mono text-[10px] font-semibold tabular-nums",
                            isLatest ? "text-[#D9232E]" : "text-slate-400"
                          )}
                        >
                          #{turn}
                        </span>
                        <p className="line-clamp-2 text-xs font-semibold leading-tight text-slate-800">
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

      {/* Auto-Hiding Corner Fullscreen & Voice Controls */}
      <div
        className={cn(
          "fixed right-5 bottom-5 z-30 flex items-center gap-2 transition-opacity duration-300",
          controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <button
          type="button"
          onClick={() => setVoiceEnabled((prev) => !prev)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-card backdrop-blur-md transition",
            voiceEnabled
              ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
              : "border-slate-200 bg-white/95 text-slate-700 hover:bg-white"
          )}
        >
          {voiceEnabled ? (
            <>
              <Volume2 className="h-3.5 w-3.5" />
              Voz
            </>
          ) : (
            <>
              <VolumeX className="h-3.5 w-3.5" />
              Voz
            </>
          )}
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-900 shadow-card backdrop-blur-md transition hover:bg-white"
        >
          {isFullscreen ? (
            <>
              <Minimize className="h-3.5 w-3.5" />
              Salir
            </>
          ) : (
            <>
              <Maximize className="h-3.5 w-3.5" />
              Pantalla completa
            </>
          )}
        </button>
      </div>

      {/* Corporate Festive Winner Overlay */}
      <AnimatePresence>
        {activeCelebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveCelebration(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#022C70]/75 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 14 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              className="relative w-full max-w-3xl overflow-hidden rounded-[2rem] border-2 border-[#D4AF37]/75 bg-white text-center shadow-2xl"
            >
              <div className="h-2.5 w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

              <motion.div
                aria-hidden="true"
                animate={{ rotate: [-1.5, 1.5, -1.5] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                style={{ transformOrigin: "top center" }}
                className="pointer-events-none absolute top-0 right-6 select-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={initialAssets.brand.christmasOrnaments}
                  alt=""
                  draggable={false}
                  className="h-24 w-auto object-contain sm:h-28"
                />
              </motion.div>

              <div className="relative z-10 px-10 py-11 sm:py-12">
                <div className="mb-4 flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={initialAssets.brand.christmasTitle}
                    alt="Convivio Navideño"
                    draggable={false}
                    className="h-14 w-auto object-contain sm:h-16"
                  />
                </div>

                {/* Animated Christmas Bell (Campana) */}
                <motion.div
                  animate={{ rotate: [0, -12, 12, -8, 8, 0] }}
                  transition={{
                    duration: 1.3,
                    repeat: Infinity,
                    repeatDelay: 1.3,
                    ease: "easeInOut",
                  }}
                  style={{ transformOrigin: "top center" }}
                  className="mx-auto flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28"
                >
                  <Image
                    src={initialAssets.brand.christmasBell}
                    alt="Campana ganadora"
                    width={220}
                    height={220}
                    sizes="112px"
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-sm"
                  />
                </motion.div>

                <p className="mt-4 text-sm font-bold uppercase tracking-[0.22em] text-[#C8102E]">
                  ¡Tenemos Lotería!
                </p>

                <p className="mt-2 text-xl font-semibold text-[#022C70]">
                  {formatPlaceLabel(activeCelebration.place)} ·{" "}
                  {formatWinModeLabel(activeCelebration.winMode)} · Ronda{" "}
                  {activeCelebration.roundNumber || meta.roundNumber}
                </p>

                <h2 className="mt-4 text-5xl font-bold tracking-tight text-slate-900 sm:text-6xl">
                  {activeCelebration.playerName}
                </h2>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <span className="rounded-xl border border-[#D4AF37]/50 bg-amber-50/50 px-4 py-2 text-lg font-semibold text-slate-800">
                    {activeCelebration.department}
                  </span>
                  <span className="rounded-xl border border-[#D4AF37]/60 bg-[#C8102E] px-4 py-2 font-mono text-lg font-bold tabular-nums text-white shadow-soft">
                    Cartón {formatCardNumber(activeCelebration.cartonNumber)}
                  </span>
                </div>
              </div>

              {/* Subtle bottom pine corners on celebration card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2 -left-2 z-0 select-none opacity-85"
              >
                <Image
                  src={initialAssets.brand.christmasCorner}
                  alt=""
                  width={220}
                  height={220}
                  sizes="112px"
                  draggable={false}
                  className="h-24 w-24 object-contain sm:h-28 sm:w-28"
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 z-0 select-none opacity-85"
              >
                <Image
                  src={initialAssets.brand.christmasCorner}
                  alt=""
                  width={220}
                  height={220}
                  sizes="112px"
                  draggable={false}
                  className="h-24 w-24 scale-x-[-1] object-contain sm:h-28 sm:w-28"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
