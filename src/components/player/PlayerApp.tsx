"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { ExpressRegistration } from "@/components/player/ExpressRegistration";
import { PartyModulePlayerView } from "@/components/player/PartyModulePlayerView";
import { PlayerBoard } from "@/components/player/PlayerBoard";
import { QrGateScreen } from "@/components/player/QrGateScreen";
import { usePlayerSession } from "@/hooks/usePlayerSession";
import { useGamePolling } from "@/hooks/useRoomState";
import { unlockSynchronizedAudio } from "@/hooks/useSynchronizedSongPlayer";
import { loadPlayerSessionLocal } from "@/lib/cartonGenerator";
import type { AssetsCatalogPayload } from "@/types/game";

const ACTIVE_GAME_SESSION_KEY = "tritech_loteria_active_game_id_v1";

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

  // Persistent gameId preserved across URL changes, re-renders, and polling ticks
  const [activeGameId, setActiveGameId] = useState<string | null>(urlGameId);
  const [resolvedGameId, setResolvedGameId] = useState(Boolean(urlGameId));

  // Controlled registration form state kept isolated from room polling updates
  const [playerName, setPlayerName] = useState("");
  const [department, setDepartment] = useState("");

  useEffect(() => {
    if (urlGameId) {
      setActiveGameId(urlGameId);
      setResolvedGameId(true);
      try {
        window.sessionStorage.setItem(ACTIVE_GAME_SESSION_KEY, urlGameId);
      } catch {
        // Ignore sessionStorage restrictions
      }
      return;
    }

    // Fallback order if URL lacks `?game=`: sessionStorage -> localStorage saved carton
    let recovered: string | null = null;
    try {
      recovered = sanitizeParam(
        window.sessionStorage.getItem(ACTIVE_GAME_SESSION_KEY)
      );
    } catch {
      // Ignore
    }
    if (!recovered) {
      const savedSession = loadPlayerSessionLocal();
      recovered = savedSession?.gameId ?? null;
    }

    setActiveGameId(recovered);
    setResolvedGameId(true);
  }, [urlGameId]);

  // High-responsiveness 1s polling against GET /api/game/state?gameId=...
  const {
    data: gameState,
    loading,
    status: connectionStatus,
    refresh,
    replaceData,
    upsertPlayerLocal,
    syncCalledCardsLocal,
  } = useGamePolling({
    gameId: activeGameId,
    intervalMs: 1000,
    enabled: Boolean(activeGameId),
  });

  const handleSessionClosedByAdmin = useCallback(
    (profile: { playerName: string; department: string }) => {
      setPlayerName((prev) => prev || profile.playerName);
      setDepartment((prev) =>
        prev || (profile.department === "General" ? "" : profile.department)
      );
    },
    []
  );

  const {
    session,
    sessionLoaded,
    isRegistering,
    isSubmittingClaim,
    isShufflingNewRound,
    shufflingRoundNumber,
    hasPendingSync,
    error: joinError,
    sessionClosedNotice,
    activePendingClaim,
    latestRejectedClaim,
    friendlyCompletionNotice,
    winnerEntry,
    register,
    toggleMark,
    callLoteria,
    sendReaction,
    dismissRejection,
    dismissFriendlyCompletion,
  } = usePlayerSession({
    gameState,
    gameId: activeGameId,
    connectionStatus,
    onPlayerJoined: upsertPlayerLocal,
    onSyncCalledCards: syncCalledCardsLocal,
    onRefreshState: refresh,
    onSessionClosedByAdmin: handleSessionClosedByAdmin,
  });

  if (!resolvedGameId || !sessionLoaded) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#1D4ED8]" />
        <p className="text-sm font-medium text-slate-500">
          Cargando Lotería Corporativa...
        </p>
      </main>
    );
  }

  // Gate 1: No `?game=...` in QR URL and no saved session
  if (!activeGameId) {
    return <QrGateScreen brand={initialAssets.brand} reason="missing-code" />;
  }

  // Player already owns a persisted session -> switch smoothly between Lotería & live Party Modules
  if (session && session.gameId === activeGameId) {
    const meta = gameState?.exists ? gameState.metadata : null;
    const activeModule = meta?.activeModule ?? "LOTERIA";
    const livePlayer = gameState?.players.find(
      (p) => p.playerId === session.playerId
    );
    const liveTeamNumber = livePlayer?.teamNumber ?? session.teamNumber;

    return (
      <AnimatePresence mode="wait">
        {meta && activeModule !== "LOTERIA" ? (
          <motion.div
            key={`module-${activeModule}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <PartyModulePlayerView
              brand={initialAssets.brand}
              session={session}
              teamNumber={liveTeamNumber}
              activeModule={activeModule}
              modules={meta.modules}
              connectionStatus={connectionStatus}
              storageMode={gameState?.storageMode ?? "dynamodb"}
              onSyncState={replaceData}
              onSendReaction={sendReaction}
            />
          </motion.div>
        ) : (
          <motion.div
            key="module-LOTERIA"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <PlayerBoard
              brand={initialAssets.brand}
              session={session}
              deck={initialAssets.elementos}
              winMode={meta?.winMode ?? "THREE_IN_A_ROW"}
              roundNumber={meta?.roundNumber ?? 1}
              calledCards={meta?.calledCards ?? []}
              currentCardId={meta?.currentCardId ?? null}
              connectionStatus={connectionStatus}
              storageMode={gameState?.storageMode ?? "dynamodb"}
              hasPendingSync={hasPendingSync}
              activePendingClaim={activePendingClaim}
              latestRejectedClaim={latestRejectedClaim}
              friendlyCompletionNotice={friendlyCompletionNotice}
              winnerEntry={winnerEntry}
              isSubmittingClaim={isSubmittingClaim}
              isShufflingNewRound={isShufflingNewRound}
              shufflingRoundNumber={shufflingRoundNumber}
              error={joinError}
              onToggleMark={toggleMark}
              onCallLoteria={callLoteria}
              onSendReaction={sendReaction}
              onDismissRejection={dismissRejection}
              onDismissFriendlyCompletion={dismissFriendlyCompletion}
            />
          </motion.div>
        )}
      </AnimatePresence>
    );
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

  // Gate 3: Round finished and visitor has no carton
  if (meta.status === "FINISHED") {
    return <QrGateScreen brand={initialAssets.brand} reason="closed" />;
  }

  // Valid QR scanned -> Express Registration isolated from polling ticks
  return (
    <ExpressRegistration
      brand={initialAssets.brand}
      winMode={meta.winMode}
      roundNumber={meta.roundNumber}
      playerName={playerName}
      department={department}
      onPlayerNameChange={setPlayerName}
      onDepartmentChange={setDepartment}
      onSubmit={async (name, dept) => {
        unlockSynchronizedAudio();
        return register(name, dept);
      }}
      isSubmitting={isRegistering}
      joinError={joinError}
      notice={sessionClosedNotice}
      connectionStatus={connectionStatus}
      storageMode={gameState.storageMode}
    />
  );
}
