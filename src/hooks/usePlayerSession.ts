"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PollingStatus } from "@/components/ConnectionBadge";
import {
  getOrCreateDeviceId,
  loadPlayerSessionLocal,
  savePlayerSessionLocal,
} from "@/lib/cartonGenerator";
import type {
  GameStateResponse,
  PlayerItem,
  ReactionEmoji,
  StoredPlayerSession,
  WinnerEntry,
} from "@/types/game";

export function usePlayerSession(params: {
  gameState: GameStateResponse | null;
  gameId: string | null;
  connectionStatus: PollingStatus;
  onPlayerJoined: (player: PlayerItem) => void;
  onSyncCalledCards: (calledCards: string[], currentCardId: string | null) => void;
  onRefreshState: () => Promise<void>;
  onSessionClosedByAdmin?: (profile: {
    playerName: string;
    department: string;
  }) => void;
}) {
  const {
    gameState,
    gameId,
    connectionStatus,
    onPlayerJoined,
    onSyncCalledCards,
    onRefreshState,
    onSessionClosedByAdmin,
  } = params;
  const [session, setSession] = useState<StoredPlayerSession | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionClosedNotice, setSessionClosedNotice] = useState<string | null>(
    null
  );
  const [dismissedRejectionAt, setDismissedRejectionAt] = useState<number | null>(
    null
  );
  const [friendlyCompletionNotice, setFriendlyCompletionNotice] = useState<
    string | null
  >(null);
  const [isShufflingNewRound, setIsShufflingNewRound] = useState(false);
  const [shufflingRoundNumber, setShufflingRoundNumber] = useState<number | null>(
    null
  );

  const pendingMarksRef = useRef<string[] | null>(null);
  const isRegisteringRef = useRef(false);
  const verifyingCardsRef = useRef<Set<string>>(new Set());
  const shuffleEndTimerRef = useRef<number | null>(null);
  // Grace window right after joining so an in-flight stale poll NEVER wipes the new carton
  const justJoinedUntilRef = useRef<number>(0);
  const joinedAtServerTimeRef = useRef<number>(0);
  const onSessionClosedRef = useRef(onSessionClosedByAdmin);
  useEffect(() => {
    onSessionClosedRef.current = onSessionClosedByAdmin;
  }, [onSessionClosedByAdmin]);

  useEffect(() => {
    return () => {
      if (shuffleEndTimerRef.current) {
        window.clearTimeout(shuffleEndTimerRef.current);
      }
    };
  }, []);

  // Hydrate persisted mobile session strictly on client
  useEffect(() => {
    const saved = loadPlayerSessionLocal(gameId);
    setSession((prev) => {
      // Never overwrite an active in-memory session for the same gameId
      if (prev && (!gameId || prev.gameId === gameId)) return prev;
      return saved;
    });
    setSessionLoaded(true);
  }, [gameId]);

  const effectiveGameId = gameId ?? session?.gameId ?? null;

  const serverPlayer = useMemo<PlayerItem | null>(() => {
    if (!gameState?.exists || !session) return null;
    return gameState.players.find((p) => p.playerId === session.playerId) ?? null;
  }, [gameState, session]);

  // Synchronize existing player carton with full resets, round resets, and DynamoDB marks
  useEffect(() => {
    // Never touch anything while registration is in progress or user doesn't have a carton yet
    if (isRegisteringRef.current || !gameState || !session || !effectiveGameId) {
      return;
    }
    if (session.gameId !== effectiveGameId) return;

    const meta = gameState.metadata;
    const withinJoinGrace = Date.now() < justJoinedUntilRef.current;

    // 1. Authoritative full reset (sessionId changed) or game deleted
    if (!gameState.exists || !meta) {
      if (!withinJoinGrace) {
        setSession(null);
        savePlayerSessionLocal(null);
        setHasPendingSync(false);
        pendingMarksRef.current = null;
      }
      return;
    }

    if (session.sessionId && meta.sessionId && session.sessionId !== meta.sessionId) {
      setSession(null);
      savePlayerSessionLocal(null);
      setHasPendingSync(false);
      pendingMarksRef.current = null;
      return;
    }

    // Once confirmed by a fresh server poll after joining, clear grace window so an immediate admin kick takes effect right away
    if (
      serverPlayer &&
      Date.now() < justJoinedUntilRef.current &&
      gameState.serverTime > joinedAtServerTimeRef.current
    ) {
      justJoinedUntilRef.current = 0;
    }

    // Only expire missing player AFTER the join grace window has passed (same round -> removed by admin)
    if (connectionStatus === "connected" && !serverPlayer && !withinJoinGrace) {
      const removedProfile = {
        playerName: session.playerName,
        department: session.department,
      };
      setSession(null);
      savePlayerSessionLocal(null);
      setHasPendingSync(false);
      pendingMarksRef.current = null;
      setSessionClosedNotice(
        "Tu sesión de cartón fue cerrada por el administrador. Puedes generar un nuevo cartón."
      );
      onSessionClosedRef.current?.(removedProfile);
      return;
    }

    // 2. New round transition: keep player connected, update regenerated 3x3 carton & trigger 1.35s shuffle animation
    const roundChanged =
      (session.activeRoundId &&
        meta.activeRoundId &&
        session.activeRoundId !== meta.activeRoundId) ||
      (typeof session.roundNumber === "number" &&
        meta.roundNumber !== session.roundNumber);

    const cartonRegenerated =
      Boolean(serverPlayer) &&
      serverPlayer!.signature !== session.signature &&
      serverPlayer!.grid.length === 9;

    if (roundChanged || cartonRegenerated) {
      const nextGrid =
        serverPlayer && serverPlayer.grid.length === 9
          ? serverPlayer.grid
          : session.grid;
      const nextBoard =
        serverPlayer && serverPlayer.board.length === 9
          ? serverPlayer.board
          : session.board;
      const nextSignature = serverPlayer?.signature || session.signature;

      const updatedForRound: StoredPlayerSession = {
        ...session,
        activeRoundId: meta.activeRoundId,
        roundNumber: meta.roundNumber,
        grid: nextGrid,
        board: nextBoard,
        signature: nextSignature,
        markedIds: [],
        updatedAt: Date.now(),
      };
      setSession(updatedForRound);
      savePlayerSessionLocal(updatedForRound);
      setDismissedRejectionAt(null);
      setFriendlyCompletionNotice(null);
      setHasPendingSync(false);
      pendingMarksRef.current = null;

      if (cartonRegenerated || roundChanged) {
        setShufflingRoundNumber(meta.roundNumber);
        setIsShufflingNewRound(true);
        if (shuffleEndTimerRef.current) {
          window.clearTimeout(shuffleEndTimerRef.current);
        }
        shuffleEndTimerRef.current = window.setTimeout(() => {
          setIsShufflingNewRound(false);
          setShufflingRoundNumber(null);
        }, 1350);
      }
      return;
    }

    // 3. Flush queued marks on reconnect, OR recover marks from DynamoDB on re-scan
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
    async (playerName: string, department: string): Promise<boolean> => {
      if (!effectiveGameId || isRegisteringRef.current) return false;
      setError(null);
      setSessionClosedNotice(null);
      isRegisteringRef.current = true;
      setIsRegistering(true);

      try {
        const deviceId = getOrCreateDeviceId();
        const res = await fetch("/api/game/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: effectiveGameId,
            playerName: playerName.trim(),
            department: department.trim() || "General",
            deviceId,
          }),
        });

        let json: {
          ok?: boolean;
          error?: string;
          player?: PlayerItem;
          sessionId?: string;
          activeRoundId?: string;
        } = {};
        try {
          json = await res.json();
        } catch {
          // Non-JSON response
        }

        if (!res.ok || !json.player) {
          throw new Error(
            json.error ||
              `No se pudo generar tu cartón 3×3 (Error HTTP ${res.status}).`
          );
        }

        const now = Date.now();
        const newSession: StoredPlayerSession = {
          gameId: effectiveGameId,
          sessionId: json.sessionId || gameState?.metadata?.sessionId || "",
          activeRoundId:
            json.activeRoundId || gameState?.metadata?.activeRoundId || "",
          roundNumber:
            json.player.roundNumber ?? gameState?.metadata?.roundNumber ?? 1,
          playerId: json.player.playerId,
          playerName: json.player.playerName,
          department: json.player.department,
          teamNumber: json.player.teamNumber,
          cartonNumber: json.player.cartonNumber,
          grid: json.player.grid,
          board: json.player.board,
          signature: json.player.signature,
          markedIds: [],
          updatedAt: now,
        };

        // 1. Set 12s grace window & optimistically add player to polled gameState
        justJoinedUntilRef.current = now + 12000;
        joinedAtServerTimeRef.current = gameState?.serverTime ?? 0;
        onPlayerJoined(json.player);

        // 2. Persist in localStorage & transition immediately to the 3x3 board
        savePlayerSessionLocal(newSession);
        setSession(newSession);

        // 3. Background state refresh (non-blocking)
        onRefreshState().catch(() => {});
        return true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Error de conexión al generar tu cartón. Intenta de nuevo."
        );
        return false;
      } finally {
        isRegisteringRef.current = false;
        setIsRegistering(false);
      }
    },
    [effectiveGameId, gameState, onPlayerJoined, onRefreshState]
  );

  const toggleMark = useCallback(
    async (cardId: string): Promise<"marked" | "unmarked" | "blocked"> => {
      if (!effectiveGameId || !session || isShufflingNewRound) return "blocked";
      if (!session.board.includes(cardId)) return "blocked";

      const isAlreadyMarked = session.markedIds.includes(cardId);
      const calledCards = gameState?.metadata?.calledCards ?? [];

      const nextMarked = isAlreadyMarked
        ? session.markedIds.filter((id) => id !== cardId)
        : [...session.markedIds, cardId];

      // Fast path: unmarking OR cardId is already confirmed in local calledCards -> instant Optimistic UI
      if (isAlreadyMarked || calledCards.includes(cardId)) {
        const optimistic: StoredPlayerSession = {
          ...session,
          markedIds: nextMarked,
          updatedAt: Date.now(),
        };
        setSession(optimistic);
        savePlayerSessionLocal(optimistic);
        setHasPendingSync(true);

        fetch("/api/game/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: effectiveGameId,
            playerId: session.playerId,
            cardId,
            markedIds: nextMarked,
          }),
        })
          .then(async (res) => {
            if (res.ok) {
              const json = (await res.json().catch(() => ({}))) as {
                calledCards?: string[];
                currentCardId?: string | null;
              };
              if (Array.isArray(json.calledCards)) {
                onSyncCalledCards(json.calledCards, json.currentCardId ?? null);
              }
              setHasPendingSync(false);
              pendingMarksRef.current = null;
            } else if (res.status === 400) {
              setSession((curr) => {
                if (!curr) return curr;
                const reverted = {
                  ...curr,
                  markedIds: curr.markedIds.filter((id) => id !== cardId),
                  updatedAt: Date.now(),
                };
                savePlayerSessionLocal(reverted);
                return reverted;
              });
              setHasPendingSync(false);
            } else {
              pendingMarksRef.current = nextMarked;
            }
          })
          .catch(() => {
            pendingMarksRef.current = nextMarked;
          });

        return isAlreadyMarked ? "unmarked" : "marked";
      }

      // Live verification path: cardId is not yet in local calledCards (possible polling latency).
      // Do NOT reject immediately -> verify directly against DynamoDB via POST /api/game/mark.
      if (verifyingCardsRef.current.has(cardId)) {
        return "marked";
      }
      verifyingCardsRef.current.add(cardId);

      try {
        const res = await fetch("/api/game/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: effectiveGameId,
            playerId: session.playerId,
            cardId,
            markedIds: nextMarked,
          }),
        });

        if (res.ok) {
          const json = (await res.json().catch(() => ({}))) as {
            markedIds?: string[];
            calledCards?: string[];
            currentCardId?: string | null;
          };
          if (Array.isArray(json.calledCards)) {
            onSyncCalledCards(json.calledCards, json.currentCardId ?? null);
          }
          setSession((curr) => {
            if (!curr) return curr;
            const mergedMarks = Array.from(
              new Set([...curr.markedIds, cardId])
            );
            const confirmed: StoredPlayerSession = {
              ...curr,
              markedIds: mergedMarks,
              updatedAt: Date.now(),
            };
            savePlayerSessionLocal(confirmed);
            return confirmed;
          });
          setHasPendingSync(false);
          pendingMarksRef.current = null;
          return "marked";
        }

        // Only reject with shake when DynamoDB authoritatively confirms 400 (not called yet)
        return "blocked";
      } catch {
        return "blocked";
      } finally {
        verifyingCardsRef.current.delete(cardId);
      }
    },
    [effectiveGameId, session, gameState, isShufflingNewRound, onSyncCalledCards]
  );

  const sendReaction = useCallback(
    async (emoji: ReactionEmoji): Promise<boolean> => {
      if (!effectiveGameId || !session) return false;
      try {
        const res = await fetch("/api/game/reaction", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: effectiveGameId,
            playerId: session.playerId,
            playerName: session.playerName,
            emoji,
          }),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    [effectiveGameId, session]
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
      const json = (await res.json()) as {
        error?: string;
        friendlyCompletion?: boolean;
        claimReason?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "No se pudo enviar tu aviso de Lotería.");
      }
      if (json.friendlyCompletion) {
        setFriendlyCompletionNotice(
          json.claimReason || "¡Cartón completado! Sigue disfrutando el convivio"
        );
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

  const dismissFriendlyCompletion = useCallback(() => {
    setFriendlyCompletionNotice(null);
  }, []);

  return {
    session,
    sessionLoaded,
    isRegistering,
    isSubmittingClaim,
    isShufflingNewRound,
    shufflingRoundNumber,
    hasPendingSync,
    error,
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
  };
}
