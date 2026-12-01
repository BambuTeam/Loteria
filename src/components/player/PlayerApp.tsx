"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ExpressRegistration } from "@/components/player/ExpressRegistration";
import { PlayerBoard } from "@/components/player/PlayerBoard";
import { QrGateScreen } from "@/components/player/QrGateScreen";
import { usePlayerSession } from "@/hooks/usePlayerSession";
import { useGamePolling } from "@/hooks/useRoomState";
import { loadPlayerSessionLocal } from "@/lib/cartonGenerator";
import type { AssetsCatalogPayload } from "@/types/game";

interface PlayerAppProps {
  initialAssets: AssetsCatalogPayload;
}

function sanitizeParam(raw: string | null): string | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  return clean || null;
}

export function PlayerApp({ initialAssets }: PlayerAppProps) {
  const searchParams = useSearchParams();
  const urlGameId = sanitizeParam(
    searchParams.get("game") ??
      searchParams.get("mesa") ??
      searchParams.get("gameId")
  );

  const [storedGameId, setStoredGameId] = useState<string | null>(null);
  const [checkedStorage, setCheckedStorage] = useState(false);

  useEffect(() => {
    const saved = loadPlayerSessionLocal();
    setStoredGameId(saved?.gameId ?? null);
    setCheckedStorage(true);
  }, []);

  const targetGameId = urlGameId || storedGameId;

  // Lightweight 2.5s polling against GET /api/game/state?gameId=...
  const {
    data: gameState,
    loading,
    status: connectionStatus,
    refresh,
  } = useGamePolling({
    gameId: targetGameId,
    intervalMs: 2500,
    enabled: Boolean(targetGameId),
  });

  const {
    session,
    sessionLoaded,
    isRegistering,
    isSubmittingClaim,
    hasPendingSync,
    error,
    activePendingClaim,
    latestRejectedClaim,
    winnerEntry,
    register,
    toggleMark,
    callLoteria,
    dismissRejection,
  } = usePlayerSession({
    gameState,
    gameId: targetGameId,
    connectionStatus,
    onRefreshState: refresh,
  });

  if (!checkedStorage || !sessionLoaded) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#1D4ED8]" />
        <p className="text-sm font-medium text-slate-500">
          Cargando Lotería Corporativa...
        </p>
      </main>
    );
  }

  // Gate 1: No `?game=...` in QR URL and no saved session in localStorage
  if (!targetGameId) {
    return <QrGateScreen brand={initialAssets.brand} reason="missing-code" />;
  }

  if (loading && !gameState) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#1D4ED8]" />
        <p className="text-sm font-medium text-slate-500">
          Validando partida del evento...
        </p>
      </main>
    );
  }

  // Gate 2: Partida not found in DynamoDB
  if (!gameState || !gameState.exists || !gameState.metadata) {
    return <QrGateScreen brand={initialAssets.brand} reason="not-found" />;
  }

  const meta = gameState.metadata;

  // Player already has a persisted 3x3 carton for this game
  if (session && session.gameId === targetGameId) {
    return (
      <PlayerBoard
        brand={initialAssets.brand}
        session={session}
        deck={initialAssets.elementos}
        winMode={meta.winMode}
        currentCardId={meta.currentCardId}
        calledCount={meta.calledCards.length}
        connectionStatus={connectionStatus}
        storageMode={gameState.storageMode}
        hasPendingSync={hasPendingSync}
        activePendingClaim={activePendingClaim}
        latestRejectedClaim={latestRejectedClaim}
        winnerEntry={winnerEntry}
        isSubmittingClaim={isSubmittingClaim}
        error={error}
        onToggleMark={toggleMark}
        onCallLoteria={callLoteria}
        onDismissRejection={dismissRejection}
      />
    );
  }

  // Gate 3: Round finished and visitor has no carton
  if (meta.status === "FINISHED") {
    return <QrGateScreen brand={initialAssets.brand} reason="closed" />;
  }

  // Valid QR scanned -> show immediate express registration for unique 3x3 carton
  return (
    <ExpressRegistration
      brand={initialAssets.brand}
      winMode={meta.winMode}
      onSubmit={register}
      isSubmitting={isRegistering}
      error={error}
      connectionStatus={connectionStatus}
      storageMode={gameState.storageMode}
    />
  );
}
