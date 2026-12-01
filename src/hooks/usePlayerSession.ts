"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PollingStatus } from "@/components/ConnectionBadge";
import {
  loadPlayerSessionLocal,
  savePlayerSessionLocal,
} from "@/lib/cartonGenerator";
import type {
  GameStateResponse,
  PlayerItem,
  StoredPlayerSession,
  WinnerEntry,
} from "@/types/game";

export function usePlayerSession(params: {
  gameState: GameStateResponse | null;
  gameId: string | null;
  connectionStatus: PollingStatus;
  onRefreshState: () => Promise<void>;
}) {
  const { gameState, gameId, connectionStatus, onRefreshState } = params;
  const [session, setSession] = useState<StoredPlayerSession | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissedRejectionAt, setDismissedRejectionAt] = useState<number | null>(
    null
  );

  const pendingMarksRef = useRef<string[] | null>(null);

  // Hydrate persisted mobile session strictly on client
  useEffect(() => {
    setSession(loadPlayerSessionLocal(gameId));
    setSessionLoaded(true);
  }, [gameId]);

  const effectiveGameId = gameId ?? session?.gameId ?? null;

  // Locate server copy of this player inside polled state
  const serverPlayer = useMemo<PlayerItem | null>(() => {
    if (!gameState?.exists || !session) return null;
    return gameState.players.find((p) => p.playerId === session.playerId) ?? null;
  }, [gameState, session]);

  // Synchronize session with full resets, round resets, and pending offline marks
  useEffect(() => {
    if (!gameState || !session || !effectiveGameId) return;
    if (session.gameId !== effectiveGameId) return;

    const meta = gameState.metadata;

    // 1. Game deleted or full reset wiped players
    if (
      !gameState.exists ||
      !meta ||
      session.sessionId !== meta.sessionId ||
      (connectionStatus === "connected" && !serverPlayer)
    ) {
      setSession(null);
      savePlayerSessionLocal(null);
      setHasPendingSync(false);
      pendingMarksRef.current = null;
      return;
    }

    // 2. Quick round reset: keep exact same 3x3 carton, clear marks
    if (session.activeRoundId !== meta.activeRoundId) {
      const cleared: StoredPlayerSession = {
        ...session,
        activeRoundId: meta.activeRoundId,
        markedIds: [],
        updatedAt: Date.now(),
      };
      setSession(cleared);
      savePlayerSessionLocal(cleared);
      setDismissedRejectionAt(null);
      setHasPendingSync(false);
      pendingMarksRef.current = null;
      return;
    }

    // 3. Flush queued marks on reconnect, OR hydrate marks/grid from DynamoDB if local was behind
    if (connectionStatus === "connected") {
      if (pendingMarksRef.current) {
        const toSync = pendingMarksRef.current;
        pendingMarksRef.current = null;
        fetch("/api/game/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: effectiveGameId,
            playerId: session.playerId,
            markedIds: toSync,
          }),
        })
          .then((res) => {
            if (res.ok) setHasPendingSync(false);
            else pendingMarksRef.current = toSync;
          })
          .catch(() => {
            pendingMarksRef.current = toSync;
          });
      } else if (serverPlayer && !hasPendingSync) {
        // Reconcile marks from DynamoDB when player re-opens Safari/Chrome or re-scans QR
        const serverMarks = serverPlayer.markedIds ?? [];
        const localKey = [...session.markedIds].sort().join(",");
        const serverKey = [...serverMarks].sort().join(",");
        if (
          serverKey !== localKey &&
          serverPlayer.updatedAt > session.updatedAt
        ) {
          const restored: StoredPlayerSession = {
            ...session,
            grid:
              serverPlayer.grid.length === 9 ? serverPlayer.grid : session.grid,
            board:
              serverPlayer.board.length === 9
                ? serverPlayer.board
                : session.board,
            markedIds: serverMarks,
            updatedAt: serverPlayer.updatedAt,
          };
          setSession(restored);
          savePlayerSessionLocal(restored);
        }
      }
    }
  }, [
    gameState,
    session,
    effectiveGameId,
    connectionStatus,
    serverPlayer,
    hasPendingSync,
  ]);

  const register = useCallback(
    async (playerName: string, department: string) => {
      if (!effectiveGameId) return;
      setError(null);
      setIsRegistering(true);
      try {
        const res = await fetch("/api/game/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: effectiveGameId,
            playerName,
            department,
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          player?: PlayerItem;
          sessionId?: string;
          activeRoundId?: string;
        };

        if (!res.ok || !json.player) {
          throw new Error(json.error || "No se pudo generar tu cartón 3×3.");
        }

        const newSession: StoredPlayerSession = {
          gameId: effectiveGameId,
          sessionId: json.sessionId ?? "",
          activeRoundId: json.activeRoundId ?? "",
          playerId: json.player.playerId,
          playerName: json.player.playerName,
          department: json.player.department,
          cartonNumber: json.player.cartonNumber,
          grid: json.player.grid,
          board: json.player.board,
          signature: json.player.signature,
          markedIds: [],
          updatedAt: Date.now(),
        };
        setSession(newSession);
        savePlayerSessionLocal(newSession);
        await onRefreshState();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Error de conexión al generar tu cartón."
        );
      } finally {
        setIsRegistering(false);
      }
    },
    [effectiveGameId, onRefreshState]
  );

  const toggleMark = useCallback(
    (cardId: string) => {
      if (!effectiveGameId) return;
      setSession((prev) => {
        if (!prev || !prev.board.includes(cardId)) return prev;

        const exists = prev.markedIds.includes(cardId);
        const nextMarked = exists
          ? prev.markedIds.filter((id) => id !== cardId)
          : [...prev.markedIds, cardId];

        const optimistic: StoredPlayerSession = {
          ...prev,
          markedIds: nextMarked,
          updatedAt: Date.now(),
        };
        savePlayerSessionLocal(optimistic);
        setHasPendingSync(true);

        fetch("/api/game/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: effectiveGameId,
            playerId: prev.playerId,
            markedIds: nextMarked,
          }),
        })
          .then((res) => {
            if (res.ok) {
              setHasPendingSync(false);
              pendingMarksRef.current = null;
            } else {
              pendingMarksRef.current = nextMarked;
            }
          })
          .catch(() => {
            pendingMarksRef.current = nextMarked;
          });

        return optimistic;
      });
    },
    [effectiveGameId]
  );

  const callLoteria = useCallback(async () => {
    if (!session || !effectiveGameId) return;
    setError(null);
    setIsSubmittingClaim(true);
    try {
      const res = await fetch("/api/game/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: effectiveGameId,
          playerId: session.playerId,
          markedIds: session.markedIds,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "No se pudo enviar tu aviso de Lotería.");
      }
      await onRefreshState();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo enviar tu Lotería. Revisa tu conexión."
      );
    } finally {
      setIsSubmittingClaim(false);
    }
  }, [session, effectiveGameId, onRefreshState]);

  const activePendingClaim = useMemo(
    () =>
      serverPlayer?.hasClaimedLoteria && serverPlayer.claimStatus === "pending"
        ? serverPlayer
        : null,
    [serverPlayer]
  );

  const latestRejectedClaim = useMemo(() => {
    if (!serverPlayer || serverPlayer.claimStatus !== "rejected") return null;
    const ts = serverPlayer.resolvedAt ?? serverPlayer.claimedAt ?? 0;
    if (dismissedRejectionAt === ts) return null;
    return serverPlayer;
  }, [serverPlayer, dismissedRejectionAt]);

  const winnerEntry = useMemo<WinnerEntry | null>(() => {
    if (!gameState?.metadata || !session) return null;
    return (
      Object.values(gameState.metadata.winners).find(
        (w) => w.playerId === session.playerId
      ) ?? null
    );
  }, [gameState, session]);

  const dismissRejection = useCallback(() => {
    if (latestRejectedClaim) {
      setDismissedRejectionAt(
        latestRejectedClaim.resolvedAt ?? latestRejectedClaim.claimedAt ?? 0
      );
    }
  }, [latestRejectedClaim]);

  return {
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
  };
}
